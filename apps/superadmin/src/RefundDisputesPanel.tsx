import React, { useCallback, useEffect, useState } from "react";
import { validateRefundDisputeEvidenceFile, canReconcileEvidenceSubmission, canSubmitDisputeEvidence, canRetryEvidenceSubmission } from "./refund-dispute-ui-contract.js";

type Row = Record<string, unknown>;
type Request = (path: string, method?: string, body?: unknown) => Promise<unknown>;
type Props = { request: Request; setError: (value: string) => void; setNotice: (value: string) => void };

const text = (value: unknown, fallback = "—") => value === null || value === undefined || value === "" ? fallback : String(value);
const localDateTime = (value: string) => value ? new Date(value).toLocaleString() : "—";
const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
};

export default function RefundDisputesPanel({ request, setError, setNotice }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [alerts, setAlerts] = useState<Row[]>([]);
  const [status, setStatus] = useState("");
  const [alertStatus, setAlertStatus] = useState("open");
  const [selected, setSelected] = useState<Row | null>(null);
  const [events, setEvents] = useState<Row[]>([]);
  const [submissions, setSubmissions] = useState<Row[]>([]);
  const [submissionHistory, setSubmissionHistory] = useState<{ submissionId: string; events: Row[]; nextOffset: number | null } | null>(null);
  const [files, setFiles] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [createForm, setCreateForm] = useState({ refundIntentId: "", providerCode: "", providerDisputeId: "", amountMinor: "", currencyCode: "INR", reasonCode: "", evidenceDueAt: "", note: "Dispute received from payment provider" });
  const [transitionForm, setTransitionForm] = useState({ status: "evidence_submitted", note: "", evidenceReference: "" });
  const [syncForm, setSyncForm] = useState({ providerEventId: "", providerStatus: "needs_response", occurredAt: new Date().toISOString().slice(0, 16), providerReference: "", note: "Verified provider dispute snapshot" });
  const [evidenceNote, setEvidenceNote] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [submissionNote, setSubmissionNote] = useState("");
  const [staleBatchNote,setStaleBatchNote]=useState("");
  const [tenantStaleQueue,setTenantStaleQueue]=useState<Row[]>([]);const [referenceRecoveryRequests,setReferenceRecoveryRequests]=useState<Row[]>([]);
  const [tenantStaleNote,setTenantStaleNote]=useState("");
  const [reconcileNotes, setReconcileNotes] = useState<Record<string, string>>({});
  const [ackNotes, setAckNotes] = useState<Record<string, string>>({});

  const loadTenantStaleQueue=async()=>{setBusy(true);setError("");try{const [data,requests]=await Promise.all([request("/billing/refund-disputes/evidence/submissions/reconciliation-queue?limit=25"),request("/billing/refund-disputes/evidence/submissions/reference-recovery-requests")]);setTenantStaleQueue(data as Row[]);setReferenceRecoveryRequests(requests as Row[]);setNotice(`Loaded ${data.length} aged evidence submissions and ${requests.length} reference recovery requests.`);}catch(error){setError(error instanceof Error?error.message:"Unable to load tenant evidence reconciliation queue");}finally{setBusy(false);}};
  const proposeProviderReferenceRecovery=async(row:Row)=>{const providerSubmissionId=window.prompt("Provider evidence submission ID copied from provider dashboard/support case");if(!providerSubmissionId?.trim())return;const evidenceReference=window.prompt("HTTPS URL for provider dashboard/support evidence");if(!evidenceReference?.trim())return;const note=window.prompt("Explain how the provider reference was verified (8+ characters)");if(!note||note.trim().length<8)return;setBusy(true);setError("");try{await request("/billing/refund-disputes/"+encodeURIComponent(String(row.disputeId))+"/evidence/submissions/"+encodeURIComponent(String(row.id))+"/reference-recovery-requests","POST",{providerSubmissionId:providerSubmissionId.trim(),evidenceReference:evidenceReference.trim(),note:note.trim()});setNotice("Provider reference recovery submitted for independent review.");await loadTenantStaleQueue();}catch(error){setError(error instanceof Error?error.message:"Unable to request provider reference recovery");}finally{setBusy(false);}};
const reviewProviderReferenceRecovery=async(requestId:string,decision:"approved"|"rejected")=>{const note=window.prompt("Independent review evidence and decision note (8+ characters)");if(!note||note.trim().length<8)return;setBusy(true);setError("");try{await request("/billing/refund-disputes/evidence/submissions/reference-recovery-requests/"+encodeURIComponent(requestId)+"/review","POST",{decision,note:note.trim()});setNotice("Provider reference recovery "+decision+". Approved references now require provider status reconciliation.");await loadTenantStaleQueue();}catch(error){setError(error instanceof Error?error.message:"Unable to review provider reference recovery");}finally{setBusy(false);}};const reconcileTenantStaleQueue=async()=>{if(tenantStaleNote.trim().length<8)return;setBusy(true);setError("");try{const result=await request("/billing/refund-disputes/evidence/submissions/reconcile-stale","POST",{note:tenantStaleNote.trim(),limit:25}) as Row;setNotice(`Tenant evidence reconciliation: ${text(result.completed,"0")} completed, ${text(result.failed,"0")} failed.`);const data=await request("/billing/refund-disputes/evidence/submissions/reconciliation-queue?limit=25") as Row[];setTenantStaleQueue(data);const refreshed=await refresh();if(selected){const current=refreshed.find(row=>String(row.id)===String(selected.id))??selected;await refreshSelected(current);}}catch(error){setError(error instanceof Error?error.message:"Tenant evidence reconciliation failed");}finally{setBusy(false);}};
  const refresh = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const query = status ? `?status=${encodeURIComponent(status)}` : "";
      const alertQuery = alertStatus ? `?status=${encodeURIComponent(alertStatus)}` : "";
      const [disputes, deadlineAlerts] = await Promise.all([
        request(`/billing/refund-disputes${query}`),
        request(`/billing/refund-dispute-deadline-alerts${alertQuery}`)
      ]);
      setRows(disputes as Row[]); setAlerts(deadlineAlerts as Row[]);
      return disputes as Row[];
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to load refund disputes"); return []; }
    finally { setBusy(false); }
  }, [request, setError, status, alertStatus]);

  useEffect(() => { void refresh(); }, [refresh]);

  const loadSubmissionHistory = useCallback(async (disputeId: string, submissionId: string, offset = 0, append = false) => {
    const page = await request(`/billing/refund-disputes/${encodeURIComponent(disputeId)}/evidence/submissions/${encodeURIComponent(submissionId)}/events?limit=50&offset=${offset}`) as Row;
    const pageEvents = Array.isArray(page.events) ? page.events as Row[] : [];
    setSubmissionHistory(previous => ({
      submissionId,
      events: append && previous?.submissionId === submissionId ? [...previous.events, ...pageEvents] : pageEvents,
      nextOffset: typeof page.nextOffset === "number" ? page.nextOffset : null
    }));
  }, [request]);

  const refreshSelected = useCallback(async (dispute: Row) => {
    const id = encodeURIComponent(String(dispute.id));
    const [eventRows, submissionRows, evidenceRows] = await Promise.all([
      request(`/billing/refund-disputes/${id}/events`),
      request(`/billing/refund-disputes/${id}/evidence/submissions`),
      request(`/billing/refund-disputes/${id}/evidence/files`)
    ]);
    setSelected(dispute); setEvents(eventRows as Row[]); setSubmissions(submissionRows as Row[]); setFiles(evidenceRows as Row[]);
    if (submissionHistory?.submissionId) {
      const stillExists = (submissionRows as Row[]).some(row => String(row.id) === submissionHistory.submissionId);
      if (stillExists) await loadSubmissionHistory(String(dispute.id), submissionHistory.submissionId);
      else if ((submissionRows as Row[]).length) await loadSubmissionHistory(String(dispute.id), String((submissionRows as Row[])[0].id));
      else setSubmissionHistory(null);
    } else if ((submissionRows as Row[]).length) {
      await loadSubmissionHistory(String(dispute.id), String((submissionRows as Row[])[0].id));
    }
  }, [request, submissionHistory?.submissionId, loadSubmissionHistory]);

  const run = async (label: string, path: string, body: unknown, refreshDetail = true): Promise<boolean> => {
    if (!window.confirm(`Confirm ${label}? This action is audited and may contact the configured provider.`)) return false;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request(path, "POST", body) as Row;
      setNotice(`${label}: ${text(result.status, "request accepted")}. Provider acceptance is not a financial refund confirmation.`);
      const refreshedRows = await refresh();
      if (selected && refreshDetail) {
        const current = refreshedRows.find(row => String(row.id) === String(selected.id)) ??
          { ...selected, ...(result.status ? { status: result.status } : {}) };
        try { await refreshSelected(current); }
        catch { setNotice(value => `${value} Dispute details could not be refreshed; use Refresh details to retry.`); }
      }
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : `${label} failed`);
      if (selected) { try { await refreshSelected(selected); } catch { /* retain original operation error */ } }
      return false;
    } finally { setBusy(false); }
  };

  const createDispute = async () => {
    if (!createForm.providerCode.trim() || !createForm.providerDisputeId.trim() || !/^\d{1,14}$/.test(createForm.amountMinor) || BigInt(createForm.amountMinor || "0") <= 0n || createForm.currencyCode.length !== 3 || createForm.reasonCode.trim().length < 2 || createForm.note.trim().length < 5) {
      setError("Complete provider, dispute ID, positive amount in minor units, 3-letter currency, reason and a 5-character note."); return;
    }
    const body = { ...createForm, refundIntentId: createForm.refundIntentId.trim() || null,
      evidenceDueAt: createForm.evidenceDueAt ? new Date(createForm.evidenceDueAt).toISOString() : null };
    const saved = await run("create dispute", "/billing/refund-disputes", body, false);
    if (saved) setCreateForm(v => ({ ...v, refundIntentId: "", providerDisputeId: "", amountMinor: "", reasonCode: "", evidenceDueAt: "" }));
  };

  const uploadEvidence = async () => {
    if (!selected || !evidenceFile) return;
    const contentType = evidenceFile.type;
    const fileError = validateRefundDisputeEvidenceFile({ size: evidenceFile.size, type: contentType });
    if (fileError) { setError(fileError); return; }
    if (evidenceNote.trim().length < 5) { setError("Evidence note must contain at least 5 characters."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const contentBase64 = toBase64(new Uint8Array(await evidenceFile.arrayBuffer()));
      const body = { fileName: evidenceFile.name, contentType, contentBase64, note: evidenceNote.trim() };
      await request(`/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/evidence/upload`, "POST", body);
      setNotice("Evidence uploaded and checksum-verified by the storage gateway."); setEvidenceFile(null); setEvidenceNote("");
      await refreshSelected(selected); await refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Evidence upload failed"); }
    finally { setBusy(false); }
  };

  const downloadEvidence = async (file: Row) => {
    if (!selected) return;
    const popup = window.open("about:blank", "_blank");
    if (!popup) { setError("Allow pop-ups to open the short-lived evidence download URL."); return; }
    popup.opener = null;
    setBusy(true); setError("");
    try {
      const result = await request(`/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/evidence/files/${encodeURIComponent(String(file.id))}/download`) as Row;
      if (typeof result.url !== "string") throw new Error("Storage gateway did not return a download URL");
      popup.location.href = result.url;
    } catch (error) { popup.close(); setError(error instanceof Error ? error.message : "Unable to create evidence download URL"); }
    finally { setBusy(false); }
  };


  const configureEvidenceRetention = async () => {
    const raw = window.prompt("Tenant-approved evidence retention days (30–3650). Confirm legal/accounting requirements before setting this policy.");
    if (!raw) return;
    const days = Number(raw);
    if (!Number.isInteger(days) || days < 30 || days > 3650) { setError("Retention days must be an integer from 30 to 3650."); return; }
    const note = window.prompt("Audit note for the retention policy change (minimum 8 characters).");
    if (!note || note.trim().length < 8) return;
    setBusy(true);
    try { await request("/billing/refund-disputes/evidence-retention/policy", "PUT", { retentionDays: days, note: note.trim() }); setNotice("Evidence retention policy saved and existing retention dates recalculated."); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to update evidence retention policy"); }
    finally { setBusy(false); }
  };
  const loadEvidenceRetention = async () => {
    setBusy(true);
    try {
      const result = await request("/billing/refund-disputes/evidence-retention") as Row;
      const summary = (result.summary ?? {}) as Row;
      const policy = (result.policy ?? {}) as Row;
      setNotice("Evidence retention policy: " + text(policy.retentionDays, "not configured") + " days. Files: " + text(summary.total, "0") + "; retained " + text(summary.retained, "0") + "; delete pending " + text(summary.delete_pending, "0") + "; failed " + text(summary.delete_failed, "0") + "; deleted " + text(summary.deleted, "0") + "; legal holds " + text(summary.legal_hold_count, "0") + ".");
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to load evidence retention status"); }
    finally { setBusy(false); }
  };
  const processEvidenceRetention = async () => {
    if (!window.confirm("Process expired evidence? Only terminal disputes without active legal holds or ambiguous provider submissions are eligible, and the storage gateway must confirm exact object deletion.")) return;
    setBusy(true);
    try { const result = await request("/billing/refund-disputes/evidence-retention/process", "POST", { limit: 25 }) as Row; setNotice("Evidence retention: " + text(result.deleted, "0") + " deleted, " + text(result.failed, "0") + " failed, " + text(result.skipped, "0") + " skipped."); }
    catch (error) { setError(error instanceof Error ? error.message : "Evidence retention processing failed"); }
    finally { setBusy(false); }
  };
  const setSelectedLegalHold = async (held: boolean) => {
    if (!selected) return;
    const note = window.prompt(held ? "Reason for placing the legal hold." : "Reason for releasing the legal hold.");
    if (!note || note.trim().length < 8) return;
    setBusy(true);
    try { await request("/billing/refund-disputes/" + encodeURIComponent(String(selected.id)) + "/evidence/legal-hold", "POST", { held, note: note.trim() }); setNotice(held ? "Legal hold placed on dispute evidence." : "Legal hold released; retention schedule remains in force."); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to change legal hold"); }
    finally { setBusy(false); }
  };
  return <>
    <section className="panel">
      <h2>Evidence retention governance</h2>
      <p>Configure the tenant-approved retention period, place or release legal holds, and process expired files. Physical deletion requires exact confirmation from the configured storage gateway.</p>
      <div className="actions">
        <button className="secondary" disabled={busy} onClick={loadEvidenceRetention}>View retention status</button>
        <button className="secondary" disabled={busy} onClick={configureEvidenceRetention}>Configure retention policy</button>
        <button className="secondary" disabled={busy} onClick={processEvidenceRetention}>Process eligible expired evidence</button>
        {selected && <><button className="secondary" disabled={busy} onClick={() => setSelectedLegalHold(true)}>Place legal hold</button><button className="secondary" disabled={busy} onClick={() => setSelectedLegalHold(false)}>Release legal hold</button></>}
      </div>
    </section>
    <section className="panel">
      <h2>Refund dispute operations</h2>
      <p>Manage provider disputes, evidence files, submission status, provider synchronization and response deadlines. Provider evidence acceptance does not mean the dispute was won or a refund was financially confirmed.</p>
      <section aria-label="Tenant-wide aged evidence reconciliation">
        <h3>Aged provider evidence submissions across this tenant</h3>
        <p>Only submissions at least five minutes old with a provider reference are listed. Batch reconciliation checks provider status; it never resends evidence automatically.</p>
        <div className="actions"><button className="secondary" disabled={busy} onClick={loadTenantStaleQueue}>Load tenant reconciliation queue</button></div>
        {tenantStaleQueue.length>0&&<div className="table-wrap"><table><thead><tr><th>Dispute</th><th>Provider</th><th>Submission</th><th>Reconciliation mode</th><th>Status</th><th>Last updated</th><th>Action</th></tr></thead><tbody>{tenantStaleQueue.map(row=><tr key={String(row.id)}><td>{text(row.providerDisputeId)}<small>{text(row.disputeId)}</small></td><td>{text(row.providerCode)}</td><td><code>{text(row.providerSubmissionId,"No provider reference")}</code></td><td>{text(row.reconciliationMode)}</td><td>{text(row.status)}</td><td>{localDateTime(String(row.updatedAt??""))}</td><td>{row.reconciliationMode==="manual_reference_review"&&<button className="secondary" disabled={busy} onClick={()=>proposeProviderReferenceRecovery(row)}>Submit reference for review</button>}</td></tr>)}</tbody></table></div>}
        {referenceRecoveryRequests.length>0&&<section className="panel"><h3>Provider reference recovery — independent review</h3>{referenceRecoveryRequests.map((item:any)=><article key={String(item.requestId)}><p>Submission {text(item.submissionId)} · proposed provider ID {text(item.providerSubmissionId)}</p><p>{text(item.note)}</p><p>Evidence: {text(item.evidenceReference)}</p><div className="actions"><button className="secondary" disabled={busy} onClick={()=>reviewProviderReferenceRecovery(String(item.requestId),"approved")}>Approve</button><button className="secondary" disabled={busy} onClick={()=>reviewProviderReferenceRecovery(String(item.requestId),"rejected")}>Reject</button></div></article>)}</section>}<label>Tenant batch reconciliation note<textarea rows={2} value={tenantStaleNote} onChange={event=>setTenantStaleNote(event.target.value)} placeholder="Document why aged provider submissions are being reconciled"/></label>
        <button disabled={busy||tenantStaleNote.trim().length<8} onClick={reconcileTenantStaleQueue}>Reconcile tenant queue (up to 25)</button>
      </section>
      <div className="fields">
        <label>Dispute status<select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{["open", "evidence_submitted", "won", "lost", "closed"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Deadline alerts<select value={alertStatus} onChange={event => setAlertStatus(event.target.value)}><option value="open">Open alerts</option><option value="acknowledged">Acknowledged alerts</option><option value="">All alerts</option></select></label>
      </div>
      <div className="actions"><button className="secondary" disabled={busy} onClick={refresh}>Refresh disputes and deadlines</button></div>
      <div className="table-wrap"><table><thead><tr><th>Provider dispute</th><th>Amount</th><th>Status</th><th>Evidence deadline</th><th>Reason</th><th>Details</th></tr></thead><tbody>
        {rows.map(row => <tr key={String(row.id)}><td>{text(row.provider_code)}<br/><code>{text(row.provider_dispute_id)}</code><br/><small>{text(row.id)}</small></td><td>{text(row.amount_minor)} {text(row.currency_code)}</td><td>{text(row.status)}</td><td>{localDateTime(String(row.evidence_due_at ?? ""))}</td><td>{text(row.reason_code)}</td><td><button className="secondary" disabled={busy} onClick={() => refreshSelected(row).catch(error => setError(error instanceof Error ? error.message : "Unable to load dispute details"))}>Open</button></td></tr>)}
      </tbody></table></div>
      {!rows.length && <p className="muted">No disputes loaded. Refresh after connecting with a role that has dispute-management permission.</p>}
    </section>

    <section className="panel">
      <h2>Register provider dispute</h2>
      <p>Use the provider's original dispute ID and amount. If linked to a refund intent, the API verifies provider, amount and currency against that intent.</p>
      <div className="fields">
        <label>Provider code<input value={createForm.providerCode} onChange={event => setCreateForm(v => ({ ...v, providerCode: event.target.value }))} placeholder="stripe" /></label>
        <label>Provider dispute ID<input value={createForm.providerDisputeId} onChange={event => setCreateForm(v => ({ ...v, providerDisputeId: event.target.value }))} /></label>
        <label>Refund intent ID (optional)<input value={createForm.refundIntentId} onChange={event => setCreateForm(v => ({ ...v, refundIntentId: event.target.value }))} /></label>
        <label>Amount in minor units<input inputMode="numeric" value={createForm.amountMinor} onChange={event => setCreateForm(v => ({ ...v, amountMinor: event.target.value }))} placeholder="12500" /></label>
        <label>Currency<input maxLength={3} value={createForm.currencyCode} onChange={event => setCreateForm(v => ({ ...v, currencyCode: event.target.value.toUpperCase() }))} /></label>
        <label>Reason code<input value={createForm.reasonCode} onChange={event => setCreateForm(v => ({ ...v, reasonCode: event.target.value }))} /></label>
        <label>Evidence due at<input type="datetime-local" value={createForm.evidenceDueAt} onChange={event => setCreateForm(v => ({ ...v, evidenceDueAt: event.target.value }))} /></label>
      </div>
      <label>Operator note<textarea rows={2} value={createForm.note} onChange={event => setCreateForm(v => ({ ...v, note: event.target.value }))} /></label>
      <button disabled={busy} onClick={createDispute}>Register dispute</button>
    </section>

    <section className="panel">
      <h2>Evidence deadline alerts</h2>
      <p>Alerts are generated by the configured deadline worker. Acknowledging an alert records operator acknowledgement; it does not change the provider deadline.</p>
      <div className="table-wrap"><table><thead><tr><th>Provider dispute</th><th>Alert</th><th>Due at</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {alerts.map(alert => <tr key={String(alert.id)}><td>{text(alert.provider_code)} · {text(alert.provider_dispute_id)}<br/><small>{text(alert.reason_code)}</small></td><td>{text(alert.alert_type)}</td><td>{localDateTime(String(alert.evidence_due_at ?? ""))}</td><td>{text(alert.status)}</td><td>{alert.status === "open" ? <div className="actions"><input aria-label="Acknowledgement note" placeholder="Acknowledgement note" value={ackNotes[String(alert.id)] ?? ""} onChange={event => setAckNotes(v => ({ ...v, [String(alert.id)]: event.target.value }))} /><button className="secondary" disabled={busy || (ackNotes[String(alert.id)] ?? "").trim().length < 5} onClick={() => run("acknowledge deadline alert", `/billing/refund-dispute-deadline-alerts/${encodeURIComponent(String(alert.id))}/acknowledge`, { note: ackNotes[String(alert.id)].trim() }, false)}>Acknowledge</button></div> : text(alert.acknowledged_at ? localDateTime(String(alert.acknowledged_at)) : "—")}</td></tr>)}
      </tbody></table></div>
      {!alerts.length && <p className="muted">No deadline alerts in this filter. The deadline worker must be running for new alerts to be generated.</p>}
    </section>

    {selected && <section className="panel">
      <div className="actions" style={{ justifyContent: "space-between" }}><h2>Dispute details</h2><button className="secondary" onClick={() => { setSelected(null); setEvents([]); setSubmissions([]); setSubmissionHistory(null); setFiles([]); }}>Close</button></div>
      <p><strong>{text(selected.provider_code)} · {text(selected.provider_dispute_id)}</strong> · {text(selected.status)} · {text(selected.amount_minor)} {text(selected.currency_code)}</p>
      <div className="actions"><button className="secondary" disabled={busy} onClick={() => refreshSelected(selected).catch(error => setError(error instanceof Error ? error.message : "Refresh failed"))}>Refresh details</button></div>

      <h3>Dispute status transition</h3>
      <div className="fields"><label>Next status<select value={transitionForm.status} onChange={event => setTransitionForm(v => ({ ...v, status: event.target.value }))}>{["open", "evidence_submitted", "won", "lost", "closed"].map(value => <option key={value}>{value}</option>)}</select></label><label>Evidence reference (optional)<input value={transitionForm.evidenceReference} onChange={event => setTransitionForm(v => ({ ...v, evidenceReference: event.target.value }))} /></label></div>
      <label>Transition note<textarea rows={2} value={transitionForm.note} onChange={event => setTransitionForm(v => ({ ...v, note: event.target.value }))} /></label>
      <button disabled={busy || transitionForm.note.trim().length < 5} onClick={() => run("dispute status transition", `/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/transitions`, { status: transitionForm.status, note: transitionForm.note.trim(), evidenceReference: transitionForm.evidenceReference.trim() || null })}>Apply status transition</button>

      <h3>Provider snapshot synchronization</h3>
      <p>Only enter a snapshot after verifying it against the provider. This records an idempotent provider event; it does not submit evidence or confirm a refund.</p>
      <div className="fields"><label>Provider event ID<input value={syncForm.providerEventId} onChange={event => setSyncForm(v => ({ ...v, providerEventId: event.target.value }))} /></label><label>Provider status<select value={syncForm.providerStatus} onChange={event => setSyncForm(v => ({ ...v, providerStatus: event.target.value }))}>{["needs_response", "under_review", "won", "lost", "closed"].map(value => <option key={value}>{value}</option>)}</select></label><label>Occurred at<input type="datetime-local" value={syncForm.occurredAt} onChange={event => setSyncForm(v => ({ ...v, occurredAt: event.target.value }))} /></label><label>Provider reference (optional)<input value={syncForm.providerReference} onChange={event => setSyncForm(v => ({ ...v, providerReference: event.target.value }))} /></label></div>
      <label>Synchronization note<textarea rows={2} value={syncForm.note} onChange={event => setSyncForm(v => ({ ...v, note: event.target.value }))} /></label>
      <button disabled={busy || syncForm.providerEventId.trim().length < 3 || syncForm.note.trim().length < 5} onClick={() => run("provider snapshot synchronization", `/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/provider-sync`, { providerEventId: syncForm.providerEventId.trim(), providerStatus: syncForm.providerStatus, occurredAt: new Date(syncForm.occurredAt).toISOString(), providerReference: syncForm.providerReference.trim() || null, note: syncForm.note.trim() })}>Synchronize verified provider snapshot</button>

      <h3>Evidence files</h3>
      <div className="table-wrap"><table><thead><tr><th>File</th><th>Type / size</th><th>SHA-256</th><th>Uploaded</th><th>Action</th></tr></thead><tbody>
        {files.map(file => <tr key={String(file.id)}><td>{text(file.file_name)}</td><td>{text(file.content_type)}<br/>{text(file.size_bytes)} bytes</td><td><code>{text(file.sha256)}</code></td><td>{localDateTime(String(file.created_at ?? ""))}</td><td><button className="secondary" disabled={busy} onClick={() => downloadEvidence(file)}>Download</button></td></tr>)}
      </tbody></table></div>
      <label>Upload evidence file (PDF/JPEG/PNG, maximum 640 KB)<input type="file" accept="application/pdf,image/jpeg,image/png" onChange={event => setEvidenceFile(event.target.files?.[0] ?? null)} /></label>
      <label>Evidence upload note<textarea rows={2} value={evidenceNote} onChange={event => setEvidenceNote(event.target.value)} /></label>
      <button disabled={busy || !evidenceFile || evidenceNote.trim().length < 5} onClick={uploadEvidence}>Upload evidence securely</button>

      <h3>Provider evidence submissions</h3>
      <p>Submitting evidence contacts the configured provider. Processing or ambiguous outcomes must be reconciled; do not blindly resubmit.</p>
      <label>Submission note<textarea rows={2} value={submissionNote} onChange={event => setSubmissionNote(event.target.value)} /></label>
      <button disabled={busy || !canSubmitDisputeEvidence(String(selected.status), files.length, submissionNote)} onClick={() => run("submit evidence to provider", `/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/evidence/submit`, { note: submissionNote.trim() })}>Submit current evidence set</button>
      <label>Batch reconciliation note<textarea rows={2} value={staleBatchNote} onChange={event=>setStaleBatchNote(event.target.value)} placeholder="Explain why aged provider submissions are being reconciled" /></label>
      <button className="secondary" disabled={busy||staleBatchNote.trim().length<8} onClick={()=>run("reconcile aged provider evidence submissions",`/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/evidence/submissions/reconcile-stale`,{note:staleBatchNote.trim(),limit:10})}>Reconcile aged submissions (up to 10)</button>
      <div className="table-wrap"><table><thead><tr><th>Submission</th><th>Status</th><th>Provider reference</th><th>Attempts</th><th>Next retry</th><th>Last error</th><th>Action</th></tr></thead><tbody>
        {submissions.map(submission => <tr key={String(submission.id)}><td><code>{text(submission.id)}</code><br/><small>{localDateTime(String(submission.created_at ?? ""))}</small></td><td>{text(submission.status)}</td><td>{text(submission.provider_submission_id)}</td><td>{text(submission.attempt_count)}</td><td>{submission.next_attempt_at?localDateTime(String(submission.next_attempt_at)):"—"}</td><td>{text(submission.last_error)}</td><td><div className="actions"><button className="secondary" disabled={busy} onClick={() => {
          const id = String(submission.id);
          if (submissionHistory?.submissionId === id) setSubmissionHistory(null);
          else loadSubmissionHistory(String(selected.id), id).catch(error => setError(error instanceof Error ? error.message : "Unable to load submission history"));
        }}>{submissionHistory?.submissionId === String(submission.id) ? "Hide history" : "View history"}</button>
        {canRetryEvidenceSubmission(String(submission.status),submission.attempt_count,submission.next_attempt_at) && <button className="secondary" disabled={busy||submissionNote.trim().length<8} onClick={()=>run("retry this provider evidence submission",`/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/evidence/submissions/${encodeURIComponent(String(submission.id))}/retry`,{note:submissionNote.trim()})}>Retry this submission</button>}
        {canReconcileEvidenceSubmission(String(submission.status)) && <div><textarea rows={2} placeholder="Reconciliation note (8+ chars)" value={reconcileNotes[String(submission.id)] ?? ""} onChange={event => setReconcileNotes(v => ({ ...v, [String(submission.id)]: event.target.value }))} /><button className="secondary" disabled={busy || (reconcileNotes[String(submission.id)] ?? "").trim().length < 8} onClick={() => run("reconcile provider evidence submission", `/billing/refund-disputes/${encodeURIComponent(String(selected.id))}/evidence/submissions/${encodeURIComponent(String(submission.id))}/reconcile`, { note: reconcileNotes[String(submission.id)].trim() })}>Reconcile</button></div>}</div></td></tr>)}
      </tbody></table></div>
      {submissionHistory && <section aria-label="Evidence submission event history">
        <h4>Submission lifecycle history — {text(submissionHistory.submissionId)}</h4>
        <p className="muted">Append-only provider and operator events. Provider acceptance is not a dispute outcome or financial refund confirmation.</p>
        <div className="table-wrap"><table><thead><tr><th>Occurred</th><th>Event</th><th>Details</th><th>Provider submission ID</th></tr></thead><tbody>
          {submissionHistory.events.map(event => <tr key={String(event.id)}><td>{localDateTime(String(event.occurredAt ?? ""))}</td><td>{text(event.summary, text(event.eventType))}</td><td>{text(event.note)}</td><td>{text(event.providerSubmissionId)}</td></tr>)}
        </tbody></table></div>
        {submissionHistory.nextOffset !== null && <button className="secondary" disabled={busy} onClick={() => loadSubmissionHistory(String(selected.id), submissionHistory.submissionId, submissionHistory.nextOffset!, true).catch(error => setError(error instanceof Error ? error.message : "Unable to load older history"))}>Load older events</button>}
      </section>}

      <h3>Dispute event history</h3>
      <div className="table-wrap"><table><thead><tr><th>Occurred</th><th>Event</th><th>Note</th><th>Evidence reference</th><th>Provider status</th></tr></thead><tbody>
        {events.map(event => <tr key={String(event.id)}><td>{localDateTime(String(event.occurred_at ?? ""))}</td><td>{text(event.event_type)}</td><td>{text(event.note)}</td><td>{text(event.evidence_reference)}</td><td>{text(event.provider_status)}</td></tr>)}
      </tbody></table></div>
    </section>}
  </>;
}
