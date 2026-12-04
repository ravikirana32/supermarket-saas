import React,{useCallback,useEffect,useState}from"react";
type Row=Record<string,any>;
type Request=(path:string,method?:string,body?:unknown)=>Promise<unknown>;
type Props={request:Request;setError:(value:string)=>void;setNotice:(value:string)=>void};
const text=(v:unknown,fallback="—")=>v===null||v===undefined||v===""?fallback:String(v);
const money=(v:unknown,currency:unknown)=>`${text(v,"0")} ${text(currency)} minor units`;
export default function MarketplaceDisputeRecoveryPanel({request,setError,setNotice}:Props){
 const[rows,setRows]=useState<Row[]>([]),[summary,setSummary]=useState<Row|null>(null),[selected,setSelected]=useState<Row|null>(null);
 const[events,setEvents]=useState<Row[]>([]),[status,setStatus]=useState("all"),[search,setSearch]=useState(""),[busy,setBusy]=useState(false),[result,setResult]=useState<Row|null>(null);
 const[reservePolicy,setReservePolicy]=useState<Row|null>(null),[reserveEnabled,setReserveEnabled]=useState(false),[reserveBps,setReserveBps]=useState("0"),[reserveHoldDays,setReserveHoldDays]=useState("30"),[reserveRows,setReserveRows]=useState<Row[]>([]),[reserveSummary,setReserveSummary]=useState<Row|null>(null);const[commissionRows,setCommissionRows]=useState<Row[]>([]),[commissionSummary,setCommissionSummary]=useState<Row[]>([]),[commissionLocalSummary,setCommissionLocalSummary]=useState<Row[]>([]);const[fxRows,setFxRows]=useState<Row[]>([]),[fxSummary,setFxSummary]=useState<Row[]>([]);
 const refresh=useCallback(async()=>{
  setBusy(true);setError("");
  try{const query=new URLSearchParams({status,limit:"100",offset:"0"});if(search.trim())query.set("search",search.trim());
   const data=await request("/platform/marketplace/dispute-recoveries?"+query.toString()) as Row;
   setRows((data.items??[]) as Row[]);setSummary((data.summary??null) as Row|null);
   return (data.items??[]) as Row[];
  }catch(e){setError(e instanceof Error?e.message:String(e));return [];}finally{setBusy(false);}
 },[request,setError,status,search]);
 useEffect(()=>{void refresh();},[refresh]);
 const loadReserveWorkspace=useCallback(async()=>{
  setError("");
  try{
   const policy=await request("/platform/marketplace/seller-reserve-policy?currencyCode=INR") as Row;
   setReservePolicy(policy);setReserveEnabled(Boolean(policy.enabled));setReserveBps(String(policy.reserveBps??0));setReserveHoldDays(String(policy.holdDays??30));
   const ledger=await request("/platform/marketplace/seller-reserves?status=all&currencyCode=INR&limit=100") as Row;
   setReserveRows((ledger.items??[]) as Row[]);setReserveSummary((ledger.summary??null) as Row|null);
   const commission=await request("/platform/marketplace/commission-ledger?settlementCurrencyCode=INR&limit=100") as Row;
   setCommissionRows((commission.items??[]) as Row[]);setCommissionSummary((commission.summaryBySettlement??[]) as Row[]);setCommissionLocalSummary((commission.summaryByLocal??[]) as Row[]);
   const fx=await request("/platform/marketplace/fx-settlement-reconciliation?settlementCurrencyCode=INR&limit=100") as Row;
   setFxRows((fx.items??[]) as Row[]);setFxSummary((fx.summary??[]) as Row[]);
  }catch(e){setError(e instanceof Error?e.message:String(e));}
 },[request,setError]);
 useEffect(()=>{void loadReserveWorkspace();},[loadReserveWorkspace]);
 const saveReservePolicy=async()=>{
  if(!window.confirm("Apply this reserve policy to new marketplace seller payout attempts? Existing payout snapshots will not change."))return;
  setBusy(true);setError("");setNotice("");
  try{const data=await request("/platform/marketplace/seller-reserve-policy","PUT",{currencyCode:"INR",enabled:reserveEnabled,reserveBps:Number(reserveBps),holdDays:Number(reserveHoldDays)}) as Row;
   setReservePolicy(data);setNotice("Platform seller reserve policy saved. It applies to new payout attempts only.");await loadReserveWorkspace();
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 const requestReserveRelease=async(row:Row)=>{
  const available=String(row.availableReleaseAmountMinor??"0");
  const amount=window.prompt("Enter the partial reserve release amount in minor units (maximum available: "+available+"):",available);
  if(!amount)return;if(!/^[1-9][0-9]*$/.test(amount)||BigInt(amount)>BigInt(available)){setError("Release amount must be positive and no greater than the available reserve.");return;}
  const reason=window.prompt("Explain why this matured seller reserve portion should be released (at least 20 characters):");
  if(!reason)return;if(reason.trim().length<20){setError("Release reason must contain at least 20 characters.");return;}
  const idempotencyKey="seller-reserve-release-"+String(row.id)+"-"+crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{await request("/platform/marketplace/seller-reserves/"+encodeURIComponent(String(row.id))+"/release-requests","POST",{reason:reason.trim(),releaseAmountMinor:amount,idempotencyKey});setNotice("Partial reserve release request created. A different Superadmin must approve it.");await loadReserveWorkspace();}
  catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 const approveReserveRelease=async(row:Row)=>{
  if(!window.confirm("Approve and dispatch the matured seller reserve transfer?"))return;
  setBusy(true);setError("");setNotice("");
  try{const data=await request("/platform/marketplace/seller-reserve-releases/"+encodeURIComponent(String(row.releaseRequestId))+"/approve","POST") as Row;setNotice("Reserve release approval processed: "+text(data.status));await loadReserveWorkspace();}
  catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 const rejectReserveRelease=async(row:Row)=>{
  const reason=window.prompt("Reason to reject this reserve release request (minimum 5 characters):");
  if(!reason)return;if(reason.trim().length<5){setError("Rejection reason must contain at least 5 characters.");return;}
  setBusy(true);setError("");setNotice("");
  try{const data=await request("/platform/marketplace/seller-reserve-releases/"+encodeURIComponent(String(row.releaseRequestId))+"/reject","POST",{reason:reason.trim()}) as Row;setNotice("Reserve release request rejected; reserved release amount returned to availability.");await loadReserveWorkspace();}
  catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 const reconcileReserveRelease=async(row:Row)=>{
  setBusy(true);setError("");setNotice("");
  try{const data=await request("/platform/marketplace/seller-reserve-releases/"+encodeURIComponent(String(row.releaseRequestId))+"/reconcile","POST") as Row;setNotice("Reserve release reconciliation: "+text(data.status));await loadReserveWorkspace();}
  catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 };
 const select=async(row:Row)=>{setSelected(row);setResult(null);setBusy(true);setError("");try{const data=await request("/platform/marketplace/dispute-recoveries/"+encodeURIComponent(String(row.id))+"/events") as Row[];setEvents(data as Row[]);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const recover=async()=>{if(!selected)return;if(!window.confirm("Retry provider-verified seller transfer recovery for this lost dispute?"))return;
  setBusy(true);setError("");setNotice("");try{const data=await request("/platform/marketplace/dispute-recoveries/"+encodeURIComponent(String(selected.id))+"/recover","POST",{userId:String(selected.userId)}) as Row;setResult(data);setNotice("Seller recovery reconciliation pass completed.");await refresh();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const reconcile=async(reservation:Row)=>{if(!selected)return;if(!window.confirm("Reconcile the provider order and seller payout for this reservation?"))return;
  setBusy(true);setError("");setNotice("");try{const data=await request("/platform/marketplace/dispute-recovery-reservations/"+encodeURIComponent(String(reservation.id))+"/reconcile","POST",{userId:String(selected.userId)}) as Row;setResult(data);setNotice("Payment and seller-transfer reconciliation completed for this pass.");await refresh();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 return <><section className="panel"><h2>Marketplace · FX settlement reconciliation</h2>
 <p>Cross-checks each captured parent payment against child-store settlement amounts, the stored FX quote, commission/recovery/reserve allocation and actual seller-transfer outcome.</p>
 <div className="actions"><button className="secondary" disabled={busy} onClick={()=>void loadReserveWorkspace()}>Refresh FX reconciliation</button></div>
 <div className="summary-grid">{fxSummary.map(item=><div className="summary-card" key={String(item.status)}><small>{text(item.status)} · {text(item.count,"0")} entries</small><strong>FX variance {money(item.fxVarianceMinor,"INR")}</strong><small>Payment {money(item.paymentVarianceMinor,"INR")} · allocation {money(item.allocationVarianceMinor,"INR")} · transfer {money(item.transferVarianceMinor,"INR")}</small></div>)}</div>
 {fxRows.length===0?<p>No FX settlement reconciliation entries found.</p>:<div className="table-wrap"><table><thead><tr><th>Parent order / store</th><th>Local gross</th><th>Settlement gross</th><th>FX rate / variance</th><th>Payment variance</th><th>Allocation variance</th><th>Expected / actual transfer</th><th>Provider transfer</th><th>State</th></tr></thead><tbody>{fxRows.map(row=><tr key={String(row.id)}><td>{text(row.parentOrderNumber)}<small>{text(row.storeName)} · {text(row.tenantId)}</small></td><td>{money(row.localGrossMinor,row.localCurrencyCode)}</td><td>{money(row.settlementGrossMinor,row.settlementCurrencyCode)}</td><td>{text(row.fxRate)}<small>{text(row.fxSource)} · {money(row.fxVarianceMinor,row.settlementCurrencyCode)}</small></td><td>{money(row.paymentTotalVarianceMinor,row.settlementCurrencyCode)}</td><td>{money(row.allocationVarianceMinor,row.settlementCurrencyCode)}</td><td>{money(row.expectedTransferMinor,row.settlementCurrencyCode)} / {money(row.actualTransferMinor,row.settlementCurrencyCode)}</td><td>{text(row.providerTransferId)}<small>{text(row.providerTransferStatus)}</small></td><td>{text(row.status)}</td></tr>)}</tbody></table></div>}
 </section><section className="panel"><h2>Marketplace · consolidated platform commission revenue</h2>
 <p>Captured marketplace commission is consolidated across child stores after seller-transfer reconciliation matches. Each entry preserves the settlement/local currency amounts and the original child FX quote; this subledger is separate from statutory general-ledger posting.</p>
 <div className="actions"><button className="secondary" disabled={busy} onClick={()=>void loadReserveWorkspace()}>Refresh commission ledger</button></div>
 <div className="summary-grid">{commissionSummary.map(item=><div className="summary-card" key={String(item.currencyCode)}><small>Commission settlement · {text(item.currencyCode)}</small><strong>{money(item.commissionMinor,item.currencyCode)}</strong><small>{text(item.entryCount,"0")} child-store entries · gross {money(item.grossMinor,item.currencyCode)}</small></div>)}
 {commissionLocalSummary.map(item=><div className="summary-card" key={"local-"+String(item.currencyCode)}><small>Commission local · {text(item.currencyCode)}</small><strong>{money(item.commissionMinor,item.currencyCode)}</strong><small>{text(item.entryCount,"0")} entries</small></div>)}</div>
 {commissionRows.length===0?<p>No marketplace commission entries found.</p>:<div className="table-wrap"><table><thead><tr><th>Parent order / store</th><th>Gross local</th><th>Gross settlement</th><th>Commission local</th><th>Commission settlement</th><th>Recovery offset</th><th>Reserve</th><th>Seller transfer</th><th>FX snapshot</th></tr></thead><tbody>{commissionRows.map(row=><tr key={String(row.id)}><td>{text(row.parentOrderNumber)}<small>{text(row.storeName)} · {text(row.tenantId)}</small></td><td>{money(row.localGrossMinor,row.localCurrencyCode)}</td><td>{money(row.settlementGrossMinor,row.settlementCurrencyCode)}</td><td>{money(row.commissionLocalMinor,row.localCurrencyCode)}</td><td>{money(row.commissionSettlementMinor,row.settlementCurrencyCode)}</td><td>{money(row.recoveryOffsetMinor,row.settlementCurrencyCode)}</td><td>{money(row.reserveAmountMinor,row.settlementCurrencyCode)}</td><td>{money(row.sellerTransferMinor,row.settlementCurrencyCode)}</td><td>{text(row.fxRate)}<small>{text(row.fxSource)}</small></td></tr>)}</tbody></table></div>}
 </section><section className="panel"><h2>Marketplace · platform seller payout reserve</h2>
 <p>Configure the platform-wide INR reserve percentage for new marketplace payout attempts. The reserve is withheld from seller net proceeds after commission and seller-dispute recovery offsets. Existing payment attempts keep their immutable policy snapshot; release workflows are governed separately.</p>
 <div className="fields"><label><span>Reserve enabled</span><input type="checkbox" checked={reserveEnabled} onChange={e=>setReserveEnabled(e.target.checked)}/></label><label>Reserve rate (basis points)<input type="number" min="0" max="5000" value={reserveBps} onChange={e=>setReserveBps(e.target.value)}/></label><label>Hold days<input type="number" min="1" max="365" value={reserveHoldDays} onChange={e=>setReserveHoldDays(e.target.value)}/></label></div>
 <div className="actions"><button disabled={busy||!reservePolicy} onClick={()=>void saveReservePolicy()}>Save reserve policy</button><button className="secondary" disabled={busy} onClick={()=>void loadReserveWorkspace()}>Refresh finance ledgers</button></div>
 <p>Policy version {text(reservePolicy?.policyVersion,"0")} · Updated {text(reservePolicy?.updatedAt)} · {reserveEnabled?(reserveBps+" bps / "+reserveHoldDays+" days"):"Disabled"}</p>
 <div className="summary-grid"><div className="summary-card"><small>Reserved amount</small><strong>{money(reserveSummary?.reservedMinor,"INR")}</strong><small>{text(reserveSummary?.reservedCount,"0")} pending captures</small></div><div className="summary-card"><small>Held entries</small><strong>{text(reserveSummary?.heldCount,"0")}</strong></div><div className="summary-card"><small>Held amount</small><strong>{money(reserveSummary?.heldMinor,"INR")}</strong></div><div className="summary-card"><small>Released amount</small><strong>{money(reserveSummary?.releasedMinor,"INR")}</strong></div><div className="summary-card"><small>Pending release</small><strong>{money(reserveSummary?.pendingReleaseMinor,"INR")}</strong></div><div className="summary-card"><small>Available for release</small><strong>{money(reserveSummary?.availableReleaseMinor,"INR")}</strong></div></div>
 {reserveRows.length===0?<p>No seller reserve entries found.</p>:<div className="table-wrap"><table><thead><tr><th>Parent order / store</th><th>Gross</th><th>Commission</th><th>Recovery offset</th><th>Reserve</th><th>Seller payout</th><th>Hold until</th><th>Status</th><th>Release workflow</th></tr></thead><tbody>{reserveRows.map(row=><tr key={String(row.id)}><td>{text(row.parentOrderNumber)}<small>{text(row.storeName)} · {text(row.tenantId)}</small></td><td>{money(row.grossAmountMinor,row.currencyCode)}</td><td>{money(row.commissionAmountMinor,row.currencyCode)}</td><td>{money(row.recoveryOffsetMinor,row.currencyCode)}</td><td>{money(row.reserveAmountMinor,row.currencyCode)}<small>released {money(row.releasedAmountMinor,row.currencyCode)} · pending {money(row.pendingReleaseAmountMinor,row.currencyCode)} · available {money(row.availableReleaseAmountMinor,row.currencyCode)}</small><small>{text(row.reserveBps)} bps</small></td><td>{money(row.payoutAmountMinor,row.currencyCode)}</td><td>{text(row.holdUntil)}<small>{text(row.releaseReason)}</small></td><td>{text(row.status)}</td><td>
 {row.status==="held"&&row.releaseEligible&&String(row.availableReleaseAmountMinor??"0")!=="0"?<button className="secondary" disabled={busy} onClick={()=>void requestReserveRelease(row)}>Request partial / full release</button>:null}
 {row.releaseStatus==="requested"?<><button className="secondary" disabled={busy} onClick={()=>void approveReserveRelease(row)}>Approve release</button><button className="secondary" disabled={busy} onClick={()=>void rejectReserveRelease(row)}>Reject release</button></>:null}
 {["approved","dispatching","outcome_unknown","pending","attention_required"].includes(String(row.releaseStatus))?<button className="secondary" disabled={busy} onClick={()=>void reconcileReserveRelease(row)}>Reconcile release</button>:null}
 {row.releaseStatus?<small>{text(row.releaseStatus)} · {text(row.releaseProviderTransferId)} · {text(row.releaseFailureCode)} · netted {money(row.releaseRecoveryOffsetMinor,row.currencyCode)} / transfer {money(row.releaseAmountMinor,row.currencyCode)}</small>:null}
 </td></tr>)}</tbody></table></div>}
 </section><section className="panel"><h2>Marketplace · seller dispute recovery</h2><p>Monitor lost-dispute seller reversals, outstanding receivables, future-payout reservations and provider reconciliation. Actions are permission-gated and audited.</p>
 <div className="summary-grid"><div className="summary-card"><small>Recovery records</small><strong>{text(summary?.total,"0")}</strong></div><div className="summary-card"><small>Seller receivable</small><strong>{text(summary?.sellerReceivable,"0")}</strong></div><div className="summary-card"><small>Outcome unknown</small><strong>{text(summary?.outcomeUnknown,"0")}</strong></div><div className="summary-card"><small>Reserved</small><strong>{text(summary?.reservedMinor,"0")} minor</strong></div><div className="summary-card"><small>Outstanding</small><strong>{text(summary?.shortfallMinor,"0")} minor</strong></div></div>
 <div className="fields"><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All</option><option value="seller_receivable">Seller receivable</option><option value="outcome_unknown">Outcome unknown</option><option value="pending">Pending</option><option value="attention_required">Attention required</option><option value="confirmed">Confirmed</option><option value="resolved">Resolved</option></select></label><label>Search parent/store/provider dispute<input value={search} onChange={e=>setSearch(e.target.value)} maxLength={120}/></label></div>
 <div className="actions"><button disabled={busy} onClick={()=>void refresh()}>Refresh recovery queue</button></div>
 {rows.length===0?<p>No seller recovery records match this filter.</p>:<div className="table-wrap"><table><thead><tr><th>Parent order / store</th><th>Provider dispute</th><th>Status</th><th>Dispute</th><th>Reversed</th><th>Shortfall</th><th>Reserved</th><th>Inspect</th></tr></thead><tbody>{rows.map(row=><tr key={String(row.id)}><td>{text(row.parentOrderNumber)}<small>{text(row.storeName)} · {text(row.tenantId)}</small></td><td>{text(row.providerCode)} · {text(row.providerDisputeId)}</td><td>{text(row.status)}{row.failureCode?<small>{text(row.failureCode)}</small>:null}</td><td>{money(row.disputeAmountMinor,row.currencyCode)}</td><td>{money(row.reversalAmountMinor,row.currencyCode)}</td><td>{money(row.shortfallAmountMinor,row.currencyCode)}</td><td>{money(row.reservedAmountMinor,row.currencyCode)}</td><td><button className="secondary" disabled={busy} onClick={()=>void select(row)}>Details</button></td></tr>)}</tbody></table></div>}
 </section>
 {selected&&<section className="panel"><h2>{text(selected.parentOrderNumber)} · recovery details</h2><p>Parent {text(selected.parentOrderId)} · Customer {text(selected.userId)} · Store {text(selected.storeName)} · Status {text(selected.status)}</p>
 <div className="actions"><button disabled={busy||selected.status==="resolved"} onClick={()=>void recover()}>Retry seller transfer recovery</button><button className="secondary" disabled={busy} onClick={()=>void select(selected)}>Refresh events</button></div>
 {result&&<pre>{JSON.stringify(result,null,2)}</pre>}
 <h3>Future payout reservations</h3>{(selected.reservations??[]).length===0?<p>No payout reservations recorded.</p>:<div className="table-wrap"><table><thead><tr><th>Payment attempt</th><th>Attempt status</th><th>Reservation</th><th>Amount</th><th>Action</th></tr></thead><tbody>{selected.reservations.map((r:Row)=><tr key={String(r.id)}><td>{text(r.attemptId)}</td><td>{text(r.attemptStatus)}</td><td>{text(r.status)}</td><td>{money(r.amountMinor,selected.currencyCode)}</td><td><button className="secondary" disabled={busy} onClick={()=>void reconcile(r)}>Reconcile payout</button></td></tr>)}</tbody></table></div>}
 <h3>Immutable recovery events</h3>{events.length===0?<p>No events found.</p>:<div className="table-wrap"><table><thead><tr><th>Event</th><th>When</th><th>Metadata</th></tr></thead><tbody>{events.map(e=><tr key={String(e.id)}><td>{text(e.eventType)}</td><td>{text(e.createdAt)}</td><td><pre>{JSON.stringify(e.metadata,null,2)}</pre></td></tr>)}</tbody></table></div>}
 </section>}</>;
}
