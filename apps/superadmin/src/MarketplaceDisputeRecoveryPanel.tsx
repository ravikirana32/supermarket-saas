import React,{useCallback,useEffect,useState}from"react";
type Row=Record<string,any>;
type Request=(path:string,method?:string,body?:unknown)=>Promise<unknown>;
type Props={request:Request;setError:(value:string)=>void;setNotice:(value:string)=>void};
const text=(v:unknown,fallback="—")=>v===null||v===undefined||v===""?fallback:String(v);
const money=(v:unknown,currency:unknown)=>`${text(v,"0")} ${text(currency)} minor units`;
export default function MarketplaceDisputeRecoveryPanel({request,setError,setNotice}:Props){
 const[rows,setRows]=useState<Row[]>([]),[summary,setSummary]=useState<Row|null>(null),[selected,setSelected]=useState<Row|null>(null);
 const[events,setEvents]=useState<Row[]>([]),[status,setStatus]=useState("all"),[search,setSearch]=useState(""),[busy,setBusy]=useState(false),[result,setResult]=useState<Row|null>(null);
 const refresh=useCallback(async()=>{
  setBusy(true);setError("");
  try{const query=new URLSearchParams({status,limit:"100",offset:"0"});if(search.trim())query.set("search",search.trim());
   const data=await request("/platform/marketplace/dispute-recoveries?"+query.toString()) as Row;
   setRows((data.items??[]) as Row[]);setSummary((data.summary??null) as Row|null);
   return (data.items??[]) as Row[];
  }catch(e){setError(e instanceof Error?e.message:String(e));return [];}finally{setBusy(false);}
 },[request,setError,status,search]);
 useEffect(()=>{void refresh();},[refresh]);
 const select=async(row:Row)=>{setSelected(row);setResult(null);setBusy(true);setError("");try{const data=await request("/platform/marketplace/dispute-recoveries/"+encodeURIComponent(String(row.id))+"/events") as Row[];setEvents(data as Row[]);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const recover=async()=>{if(!selected)return;if(!window.confirm("Retry provider-verified seller transfer recovery for this lost dispute?"))return;
  setBusy(true);setError("");setNotice("");try{const data=await request("/platform/marketplace/dispute-recoveries/"+encodeURIComponent(String(selected.id))+"/recover","POST",{userId:String(selected.userId)}) as Row;setResult(data);setNotice("Seller recovery reconciliation pass completed.");await refresh();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const reconcile=async(reservation:Row)=>{if(!selected)return;if(!window.confirm("Reconcile the provider order and seller payout for this reservation?"))return;
  setBusy(true);setError("");setNotice("");try{const data=await request("/platform/marketplace/dispute-recovery-reservations/"+encodeURIComponent(String(reservation.id))+"/reconcile","POST",{userId:String(selected.userId)}) as Row;setResult(data);setNotice("Payment and seller-transfer reconciliation completed for this pass.");await refresh();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 return <><section className="panel"><h2>Marketplace · seller dispute recovery</h2><p>Monitor lost-dispute seller reversals, outstanding receivables, future-payout reservations and provider reconciliation. Actions are permission-gated and audited.</p>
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
