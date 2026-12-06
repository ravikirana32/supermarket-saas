import React,{useCallback,useEffect,useState}from"react";
type Row=Record<string,any>;type Request=(path:string,method?:string,body?:unknown)=>Promise<unknown>;
type Props={request:Request;setError:(value:string)=>void;setNotice:(value:string)=>void};
const show=(v:unknown)=>v===null||v===undefined||v===""?"—":String(v);
export default function CarrierProviderOperationsPanel({request,setError}:Props){
 const[data,setData]=useState<Row|null>(null),[busy,setBusy]=useState(false),[tenantFilter,setTenantFilter]=useState(""),[carrierFilter,setCarrierFilter]=useState("all");
 const refresh=useCallback(async()=>{setBusy(true);setError("");try{setData(await request("/platform/delivery/carrier-operations") as Row);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}},[request,setError]);
 useEffect(()=>{void refresh();},[refresh]);
 const items=((data?.items??[]) as Row[]).filter(t=>!tenantFilter||String(t.tenantName??"").toLowerCase().includes(tenantFilter.toLowerCase())||String(t.tenantSlug??"").toLowerCase().includes(tenantFilter.toLowerCase()));
 const rows=items.flatMap(t=>(t.shipments??[]).filter((s:Row)=>carrierFilter==="all"||s.carrierCode===carrierFilter).map((s:Row)=>({...s,tenantName:t.tenantName,tenantSlug:t.tenantSlug,tenantId:t.tenantId})));
 const carriers=[...new Set(((data?.items??[]) as Row[]).flatMap(t=>(t.shipments??[]).map((s:Row)=>String(s.carrierCode))))];
 return <section className="panel"><div className="section-head"><div><h2>Carrier provider operations</h2><p>Cross-tenant carrier health and unresolved booking outcomes. No recipient PII is exposed.</p></div><button className="secondary" disabled={busy} onClick={()=>void refresh()}>{busy?"Refreshing…":"Refresh"}</button></div>
 <div className="summary-grid"><div className="summary-card"><small>Total shipments</small><strong>{show(data?.summary?.total)}</strong></div><div className="summary-card"><small>Action required</small><strong>{show(data?.summary?.actionRequired)}</strong></div><div className="summary-card"><small>Unknown outcomes</small><strong>{show(data?.summary?.unknownOutcomes)}</strong></div><div className="summary-card"><small>Tenants scanned</small><strong>{show(data?.tenantCount)}</strong></div></div>
 <div className="fields"><label>Tenant search<input value={tenantFilter} onChange={e=>setTenantFilter(e.target.value)} placeholder="Tenant name or slug"/></label><label>Carrier<select value={carrierFilter} onChange={e=>setCarrierFilter(e.target.value)}><option value="all">All carriers</option>{carriers.map(c=><option key={c} value={c}>{c}</option>)}</select></label></div>
 {data?.truncated&&<p className="warning">Tenant scan capped at {data.tenantLimit}; additional tenants are not included.</p>}
 {busy?<p>Loading carrier operations…</p>:rows.length===0?<p>No carrier shipment records match these filters.</p>:<div className="table-wrap"><table><thead><tr><th>Tenant</th><th>Carrier</th><th>Booking status</th><th>Provider status</th><th>Count</th><th>Action required</th><th>Last updated</th></tr></thead><tbody>{rows.map((r:Row,i:number)=><tr key={r.tenantId+":"+r.carrierCode+":"+r.status+":"+r.providerStatus+":"+i}><td>{r.tenantName}<small>{r.tenantSlug}</small></td><td>{r.carrierCode}</td><td>{r.status}</td><td>{r.providerStatus}</td><td>{r.count}</td><td>{r.actionRequired}</td><td>{r.lastUpdated?new Date(r.lastUpdated).toLocaleString():"—"}</td></tr>)}</tbody></table></div>}
 </section>;
}
