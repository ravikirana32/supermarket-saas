import React,{useCallback,useEffect,useState} from "react";
type Row=Record<string,unknown>;
type Props={request:(path:string,method?:string,body?:unknown)=>Promise<any>;setError:(value:string)=>void;setNotice:(value:string)=>void};
export default function EvidenceProviderGovernancePanel({request,setError,setNotice}:Props){
 const [providers,setProviders]=useState<Row[]>([]);
 const [selected,setSelected]=useState("");
 const [audit,setAudit]=useState<Row|null>(null);
 const [providerCode,setProviderCode]=useState("");
 const [providerName,setProviderName]=useState("");
 const [documentationUrl,setDocumentationUrl]=useState("");
 const [apiBaseUrl,setApiBaseUrl]=useState("");
 const [sandboxBaseUrl,setSandboxBaseUrl]=useState("");
 const [authenticationDocumentation,setAuthenticationDocumentation]=useState("");
 const [idempotencyDocumentation,setIdempotencyDocumentation]=useState("");
 const [sandboxIsolationEvidence,setSandboxIsolationEvidence]=useState("");
 const [credentialReference,setCredentialReference]=useState("");
 const [certificateDigest,setCertificateDigest]=useState("");
 const [decision,setDecision]=useState<"approve"|"reject">("approve");
 const [note,setNote]=useState("");
 const [rotationReference,setRotationReference]=useState("");
 const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{const data=await request("/platform/evidence-providers/governance");setProviders(data.providers??[]);}catch(e){setError(e instanceof Error?e.message:"Unable to load governance.");}},[request,setError]);
 useEffect(()=>{void load();},[load]);
 const run=async(fn:()=>Promise<any>,message:string)=>{setBusy(true);setError("");try{const result=await fn();setNotice(message);await load();if(selected)await inspect(selected);return result;}catch(e){setError(e instanceof Error?e.message:"Governance operation failed.");}finally{setBusy(false);}};
 const inspect=async(code:string)=>{setSelected(code);try{setAudit(await request(`/platform/evidence-providers/governance/${encodeURIComponent(code)}/audit`));}catch(e){setError(e instanceof Error?e.message:"Audit history unavailable.");}};
 return <section className="panel">
  <h2>Evidence provider governance</h2>
  <p>Authenticated platform operations with recent-MFA step-up. Two distinct platform roles are required for approval. Production activation is intentionally disabled.</p>
  <button className="secondary" disabled={busy} onClick={()=>void load()}>Refresh governance</button>
  <h3>Provider registry</h3>
  <div className="table-wrap"><table><thead><tr><th>Provider</th><th>State</th><th>Credential version</th><th>Revoked</th><th>Updated</th><th>Action</th></tr></thead><tbody>
   {providers.map(p=><tr key={String(p.provider_code)}><td>{String(p.provider_code)}</td><td>{String(p.state)}</td><td>{String(p.credential_version)}</td><td>{String(p.production_revoked)}</td><td>{String(p.updated_at??"—")}</td><td><button className="secondary" onClick={()=>void inspect(String(p.provider_code))}>Audit</button></td></tr>)}
   {!providers.length&&<tr><td colSpan={6}>No provider governance records.</td></tr>}
  </tbody></table></div>
  <h3>Submit / update provider dossier</h3>
  <div className="form-grid">
   <label>Provider code<input value={providerCode} onChange={e=>setProviderCode(e.target.value)} placeholder="provider_code"/></label>
   <label>Provider name<input value={providerName} onChange={e=>setProviderName(e.target.value)}/></label>
   <label>Documentation URL<input value={documentationUrl} onChange={e=>setDocumentationUrl(e.target.value)} placeholder="https://provider.example/docs"/></label>
   <label>API base URL<input value={apiBaseUrl} onChange={e=>setApiBaseUrl(e.target.value)} placeholder="https://provider.example/api"/></label>
   <label>Sandbox base URL<input value={sandboxBaseUrl} onChange={e=>setSandboxBaseUrl(e.target.value)} placeholder="https://sandbox.provider.example"/></label>
   <label>External credential reference<input value={credentialReference} onChange={e=>setCredentialReference(e.target.value)} placeholder="secret://provider/name"/></label>
  </div>
  <label>Authentication documentation (minimum 20 characters)<textarea value={authenticationDocumentation} onChange={e=>setAuthenticationDocumentation(e.target.value)}/></label>
  <label>Delete idempotency documentation (minimum 20 characters)<textarea value={idempotencyDocumentation} onChange={e=>setIdempotencyDocumentation(e.target.value)}/></label>
  <label>Sandbox isolation evidence (minimum 20 characters)<textarea value={sandboxIsolationEvidence} onChange={e=>setSandboxIsolationEvidence(e.target.value)}/></label>
  <p className="muted">Required operations: healthCheck, upload, retrieve, delete.</p>
  <button disabled={busy||!providerCode||!credentialReference||!providerName||!documentationUrl||!apiBaseUrl||!sandboxBaseUrl||authenticationDocumentation.trim().length<20||idempotencyDocumentation.trim().length<20||sandboxIsolationEvidence.trim().length<20} onClick={()=>void run(()=>request("/platform/evidence-providers/governance","POST",{providerCode,dossier:{providerName,documentationUrl,apiBaseUrl,sandboxBaseUrl,credentialReference,authenticationDocumentation,operations:["healthCheck","upload","retrieve","delete"],idempotencyDocumentation,sandboxIsolationEvidence}}),"Provider dossier submitted.")}>Submit dossier (MFA)</button>
  <h3>Record sandbox certification</h3>
  <label>Independent certificate SHA-256<input value={certificateDigest} onChange={e=>setCertificateDigest(e.target.value)} placeholder="64 lowercase hexadecimal characters"/></label>
  <button disabled={busy||!selected||!/^[a-f0-9]{64}$/.test(certificateDigest)} onClick={()=>void run(()=>request(`/platform/evidence-providers/governance/${encodeURIComponent(selected)}/sandbox-certification`,"POST",{certificateDigest,checksPassed:true}),"Sandbox certificate recorded.")}>Record certificate for selected provider</button>
  <h3>Dual-control approval / rejection</h3>
  <label>Decision<select value={decision} onChange={e=>setDecision(e.target.value as "approve"|"reject")}><option value="approve">Approve</option><option value="reject">Reject</option></select></label>
  <label>Decision note<input value={note} onChange={e=>setNote(e.target.value)}/></label>
  <button disabled={busy||!selected} onClick={()=>void run(()=>request(`/platform/evidence-providers/governance/${encodeURIComponent(selected)}/approval`,"POST",{decision,note}),"Approval decision recorded.")}>Record decision (MFA)</button>
  <h3>Credential rotation</h3>
  <label>Next external secret reference<input value={rotationReference} onChange={e=>setRotationReference(e.target.value)} placeholder="secret://provider/new-version"/></label>
  <button disabled={busy||!selected||!rotationReference} onClick={()=>{if(window.confirm("Confirm credential reference rotation? Existing approvals will be invalidated."))void run(()=>request(`/platform/evidence-providers/governance/${encodeURIComponent(selected)}/credential-rotation`,"POST",{nextCredentialReference:rotationReference,confirmed:true}),"Credential reference rotated; approvals invalidated.");}}>Rotate credential reference (MFA)</button>
  <h3>Emergency revocation</h3>
  <button className="danger" disabled={busy||!selected||note.trim().length<8} onClick={()=>{if(window.confirm("Revoke provider governance and clear approvals?"))void run(()=>request(`/platform/evidence-providers/governance/${encodeURIComponent(selected)}/revoke`,"POST",{reason:note}),"Provider governance revoked.");}}>Revoke selected provider (MFA)</button>
  {audit&&<><h3>Audit &amp; approval history — {selected}</h3><h4>Approval history</h4><pre>{JSON.stringify(audit.approvals??[],null,2)}</pre><h4>Credential rotation history</h4><pre>{JSON.stringify(audit.rotations??[],null,2)}</pre><h4>Append-only governance events</h4><pre>{JSON.stringify(audit.events??[],null,2)}</pre></>}
  <p className="muted">Never enter credential values. Only opaque secret-manager references are accepted. Provider certification is recorded as supplied evidence; this console does not independently contact the provider. Production remains disabled.</p>
 </section>;
}
