import React,{useEffect,useMemo,useState} from "react";

type TerminalCredential={terminalId:string;terminalSecret:string;storeId:string;tenantSlug:string};
const API_DEFAULT="http://127.0.0.1:8080/api";
export function App(){
 const [api,setApi]=useState(API_DEFAULT),[tenant,setTenant]=useState(""),[store,setStore]=useState("");
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[token,setToken]=useState("");
 const [terminalCode,setTerminalCode]=useState("POS-01"),[terminalName,setTerminalName]=useState("Front Counter");
 const [credential,setCredential]=useState<TerminalCredential|null>(null),[q,setQ]=useState("");
 const [items,setItems]=useState<any[]>([]),[status,setStatus]=useState("Sign in with your store staff account.");
 const [cart,setCart]=useState<any[]>([]),[warehouseId,setWarehouseId]=useState(""),[stockLocationId,setStockLocationId]=useState(""),[promotionCode,setPromotionCode]=useState(""),[customerReference,setCustomerReference]=useState(""),[quotePreview,setQuotePreview]=useState<any|null>(null);
 const [receipt,setReceipt]=useState<any|null>(null),[checkoutBusy,setCheckoutBusy]=useState(false);
 const [heldSales,setHeldSales]=useState<any[]>([]),[billHistory,setBillHistory]=useState<any[]>([]),[customerMatches,setCustomerMatches]=useState<any[]>([]),[customerQuery,setCustomerQuery]=useState("");
 const [splitCart,setSplitCart]=useState<any[]>([]);
 const [customerCreditNotes,setCustomerCreditNotes]=useState<any[]>([]);
 const [customerLoyalty,setCustomerLoyalty]=useState<any|null>(null),[loyaltyRedeemPoints,setLoyaltyRedeemPoints]=useState("");
 const [customerCreditBalances,setCustomerCreditBalances]=useState<any[]>([]);
 const [reconciliationCases,setReconciliationCases]=useState<any[]>([]),[recoveryCases,setRecoveryCases]=useState<any[]>([]),[lateCaptureObligations,setLateCaptureObligations]=useState<any[]>([]),[reconciliationEvents,setReconciliationEvents]=useState<any[]>([]);
 const [reconciliationFilter,setReconciliationFilter]=useState<"open"|"resolved"|"rejected"|"all">("open"),[reconciliationBusy,setReconciliationBusy]=useState(false);
 const [resolutionNotes,setResolutionNotes]=useState<Record<string,string>>({}),[resolutionRefs,setResolutionRefs]=useState<Record<string,string>>({}),[lateCaptureRetryNotes,setLateCaptureRetryNotes]=useState<Record<string,string>>({});
 const [eventCase,setEventCase]=useState<{caseType:"provider_capture"|"partial_payment_recovery";caseId:string}|null>(null);
 const [creditIssueAdjustmentId,setCreditIssueAdjustmentId]=useState("");
 const [creditIssueAmount,setCreditIssueAmount]=useState("");
 const [creditIssueReason,setCreditIssueReason]=useState("");
 const [creditIssueKey,setCreditIssueKey]=useState(()=>crypto.randomUUID());
 const [checkoutKey,setCheckoutKey]=useState(()=>crypto.randomUUID());
 const [tenderRows,setTenderRows]=useState<Array<{id:string;method:"cash"|"upi"|"card"|"external"|"store_credit";amountMinor:string;providerCode:string;creditNoteId:string}>>([{id:crypto.randomUUID(),method:"cash",amountMinor:"",providerCode:"",creditNoteId:""}]);
 const [runtime,setRuntime]=useState<{appVersion:string;platform:string;secureStorageAvailable:boolean;deviceFingerprint:string}|null>(null);
 const [drawerId,setDrawerId]=useState(""),[openingFloat,setOpeningFloat]=useState("0"),[cashShiftId,setCashShiftId]=useState("");
 const [cashAmount,setCashAmount]=useState(""),[cashReason,setCashReason]=useState(""),[cashMovementType,setCashMovementType]=useState<"cash_in"|"cash_out"|"safe_drop">("cash_in");
 const [countedCash,setCountedCash]=useState(""),[approvalReason,setApprovalReason]=useState(""),[shiftReport,setShiftReport]=useState<any|null>(null);
 const [syncSummary,setSyncSummary]=useState({pending:0,lastSequence:0,journalBytes:0,encrypted:false}),[syncBusy,setSyncBusy]=useState(false),[offlineSnapshot,setOfflineSnapshot]=useState<any|null>(null),[offlineSnapshotBusy,setOfflineSnapshotBusy]=useState(false),[offlineSaleBusy,setOfflineSaleBusy]=useState(false),[offlineConflicts,setOfflineConflicts]=useState<any[]>([]),[hardware,setHardware]=useState<HardwareDevice[]>([]),[hardwareDiscovery,setHardwareDiscovery]=useState(""),[barcode,setBarcode]=useState(""),[scaleWeight,setScaleWeight]=useState(""),[hardwareBusy,setHardwareBusy]=useState(false);
 const headers=useMemo(()=>({"Content-Type":"application/json","Authorization":`Bearer ${token}`,"x-tenant-slug":tenant}),[token,tenant]);
 useEffect(()=>{void window.posBridge.runtimeInfo().then(setRuntime);void refreshSyncSummary();void window.posBridge.readOfflineSnapshot().then(setOfflineSnapshot).catch(err=>setStatus(`Offline snapshot unavailable: ${String(err)}`));},[]);
 async function request(path:string,init:RequestInit={},extra:Record<string,string>={}){
  const response=await fetch(`${api}${path}`,{...init,headers:{...headers,...extra,...(init.headers as any??{})}});
  const body=response.status===204?null:await response.json();
  if(!response.ok)throw new Error(body?.error?.message??body?.error??`HTTP_${response.status}`);
  return body?.data;
 }
 async function login(){
  try{const data=await request("/auth/login",{method:"POST",body:JSON.stringify({identifier:email,password})},{});
   setToken(data.accessToken);setStatus("Staff session established. Register or connect this terminal.");
  }catch(err){setStatus(String(err));}
 }
 async function register(){
  try{
   const info=runtime??await window.posBridge.runtimeInfo();
   const data=await request("/pos/terminals/register",{method:"POST",body:JSON.stringify({terminalCode,displayName:terminalName,deviceFingerprint:info.deviceFingerprint})},{"x-store-id":store});
   const c={terminalId:data.terminal.id,terminalSecret:data.terminalSecret,storeId:store,tenantSlug:tenant};
   await window.posBridge.saveTerminalCredential(JSON.stringify(c));setCredential(c);setStatus("Terminal registered. Secret stored using operating-system secure storage.");
  }catch(err){setStatus(String(err));}
 }
 async function connectSaved(){
  try{const raw=await window.posBridge.readTerminalCredential();if(!raw)throw new Error("No saved terminal credential");
   const c=JSON.parse(raw) as TerminalCredential;setCredential(c);setTenant(c.tenantSlug);setStore(c.storeId);setStatus("Saved terminal credential loaded. Sign in to continue.");
  }catch(err){setStatus(String(err));}
 }



 async function refreshSyncSummary(){
  try{setSyncSummary(await window.posBridge.syncSummary());}catch(err){setStatus(`Offline queue unavailable: ${String(err)}`);}
 }
 async function refreshOfflineSnapshot(){
  if(!credential||!token||!warehouseId||!stockLocationId)return;
  setOfflineSnapshotBusy(true);
  try{
   const query=new URLSearchParams({warehouseId,stockLocationId,limit:"100"});
   const snapshot=await request(`/sync/offline-snapshot?${query.toString()}`,{},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   await window.posBridge.saveOfflineSnapshot(snapshot);setOfflineSnapshot(snapshot);
   setStatus(`Encrypted offline catalogue snapshot saved: ${snapshot.items.length} variants, expires ${new Date(snapshot.expiresAt).toLocaleString()}.`);
  }catch(err){setStatus(`Offline snapshot refresh failed: ${String(err)}`);}
  finally{setOfflineSnapshotBusy(false);}
 }
 async function loadOfflineSnapshot(){
  try{const snapshot=await window.posBridge.readOfflineSnapshot();setOfflineSnapshot(snapshot);setStatus(snapshot?`Loaded encrypted offline snapshot with ${snapshot.items.length} variants.`:"No unexpired offline snapshot is available.");}
  catch(err){setStatus(String(err));}
 }
 async function compactOfflineJournal(){
  try{const result=await window.posBridge.compactSyncJournal();await refreshSyncSummary();setStatus(`Offline journal compacted. ${result.pending} pending events retained.`);}
  catch(err){setStatus(String(err));}
 }
 async function queueSyncDiagnostic(){
  try{
   await window.posBridge.enqueueSyncEvent({eventType:"pos.operator_note",payload:{message:"Operator-created offline sync diagnostic",storeId:credential?.storeId??null}});
   await refreshSyncSummary();setStatus("Event safely appended to this terminal's local offline journal.");
  }catch(err){setStatus(String(err));}
 }
 async function loadOfflineConflicts(){
  if(!credential)return;
  try{const rows=await request("/sync/offline-sales/conflicts",{},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});setOfflineConflicts(rows??[]);}
  catch(err){setStatus(`Unable to load offline sale conflicts: ${String(err)}`);}
 }
 async function dismissOfflineConflict(conflictId:string){
  if(!credential)return;
  const reason=window.prompt("Explain how this offline sale conflict was reviewed and resolved.");
  if(!reason||reason.trim().length<5)return;
  try{await request(`/sync/offline-sales/conflicts/${conflictId}/dismiss`,{method:"POST",body:JSON.stringify({reason})},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   await loadOfflineConflicts();setStatus("Offline reconciliation conflict dismissed with an audit reason. This does not create or modify a sale bill.");
  }catch(err){setStatus(`Conflict dismissal requires terminal-management permission and recent MFA: ${String(err)}`);}
 }
 async function syncPendingEvents(){
  if(!credential||!token||syncBusy)return;
  setSyncBusy(true);
  try{
   const pending=await window.posBridge.listPendingSyncEvents();
   if(!pending.length){await refreshSyncSummary();setStatus("No pending local sync events.");return;}
   const result=await request("/sync/push",{method:"POST",body:JSON.stringify({events:pending})},{
    "x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId
   });
   const ackIds=(result.results??[]).filter((x:any)=>x.status==="accepted_for_review"||x.status==="duplicate").map((x:any)=>x.eventId);
   if(ackIds.length)await window.posBridge.acknowledgeSyncEvents(ackIds);
   await refreshSyncSummary();
   setStatus(`Sync submitted ${ackIds.length} event(s). Events are stored for review; this does not mean sales or stock have been posted.`);
  }catch(err){setStatus(`Sync deferred; local events retained: ${String(err)}`);}
  finally{setSyncBusy(false);}
 }
 async function loadHardware(){
  try{const [saved,found]=await Promise.all([window.posBridge.listHardware(),window.posBridge.discoverHardware()]);
   setHardware(saved);setHardwareDiscovery(found.available?(found.raw??"USB discovery completed."):(found.message??"Discovery unavailable."));
  }catch(err){setStatus(`Hardware discovery failed: ${String(err)}`);}
 }
 async function saveHardware(){
  setHardwareBusy(true);
  try{await window.posBridge.saveHardware(hardware);setStatus("Hardware configuration saved securely on this POS device.");}
  catch(err){setStatus(String(err));}
  finally{setHardwareBusy(false);}
 }
 function addHardware(type:HardwareDevice["type"],connection:HardwareDevice["connection"]){
  const id=crypto.randomUUID();
  setHardware(current=>[...current,{id,type,name:`${type.replaceAll("_"," ")} ${current.filter(x=>x.type===type).length+1}`,connection,enabled:true}]);
 }
 async function printTestReceipt(){
  try{await window.posBridge.printReceipt({title:"SUPERMARKET POS TEST",lines:[{name:"Printer test",quantity:"1",amount:"0.00"}],footer:"Hardware bridge test"});setStatus("Print dialog opened for the selected operating-system printer.");}
  catch(err){setStatus(`Print test failed: ${String(err)}`);}
 }
 async function printEscPosTest(){
  try{const result=await window.posBridge.printEscPosReceipt({title:"SUPERMARKET POS TEST",lines:[{name:"ESC/POS printer test",quantity:"1",amount:"0.00"}],footer:"Thermal printer bridge"});
   setStatus(`ESC/POS bytes sent to ${result.printerId} via ${result.transport}; physical print confirmation depends on the printer.`);
  }catch(err){setStatus(`ESC/POS print failed: ${String(err)}`);}
 }
 async function kickDrawerTest(){
  try{const result=await window.posBridge.kickCashDrawer();setStatus(`Cash drawer pulse sent for ${result.drawerId}; verify physical drawer response.`);}
  catch(err){setStatus(`Cash drawer pulse failed: ${String(err)}`);}
 }
 async function readScaleHardware(){
  try{const result=await window.posBridge.readScale();setScaleWeight(String(result.weightKg));setStatus(`Stable scale reading: ${result.weightKg.toFixed(3)} kg from ${result.sampleCount} samples.`);}
  catch(err){setStatus(`Scale read failed: ${String(err)}`);}
 }
 function updateHardwareConfig(deviceId:string,key:string,value:string){
  setHardware(current=>current.map(device=>device.id===deviceId?{...device,config:{...(device.config??{}),[key]:value}}:device));
 }
 async function printCurrentReceipt(){
  if(!receipt)return;
  try{
   const lines=(receipt.lines??receipt.bill?.lines??[]).map((x:any)=>({name:String(x.product_name??x.name??"Item"),quantity:String(x.quantity??"1"),amount:String(x.line_total_minor??x.total_minor??"")}));
   await window.posBridge.printReceipt({title:`Receipt ${receipt.bill_number??receipt.bill?.bill_number??""}`,lines,footer:"Thank you for shopping"});
   setStatus("Receipt print dialog opened.");
  }catch(err){setStatus(`Receipt printing failed: ${String(err)}`);}
 }

 async function exportCurrentReceiptPdf(){
  if(!receipt)return;
  try{
   const result=await window.posBridge.exportReceiptPdf({bill:receipt.bill,lines:receipt.lines??[],tenders:receipt.tenders??[]});
   setStatus(result.saved?"GST receipt PDF saved to "+result.filePath:"Receipt PDF export canceled.");
  }catch(err){setStatus("GST receipt PDF export failed: "+String(err));}
 }

 async function lookupBarcode(){
  const code=barcode.trim();if(!code)return;setQ(code);setBarcode("");
  try{
   const data=await request(`/pos/catalogue/search?q=${encodeURIComponent(code)}&limit=20`,{},credential?{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId}:{});
   setItems(data);setStatus(`${data.length} results for scanned code ${code}.`);
  }catch(err){setStatus(String(err));}
 }
 async function restoreCashShift(){
  if(!credential)return;
  try{
   const data=await request("/cash/shifts/active",{},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   if(data?.id){setCashShiftId(data.id);setStatus(`Restored open cash shift: ${data.id}`);}
   else setStatus("No open cash shift found for this terminal and cashier.");
  }catch(err){setStatus(String(err));}
 }
 async function openCashShift(){
  if(!credential||!drawerId)return;
  try{
   const data=await request("/cash/shifts/open",{method:"POST",body:JSON.stringify({drawerId,currencyCode:"INR",openingFloatMinor:openingFloat})},
    {"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setCashShiftId(data.id);setStatus(`Cash shift opened: ${data.id}`);
  }catch(err){setStatus(String(err));}
 }
 async function recordCashMovement(){
  if(!cashShiftId||!cashAmount||!cashReason)return;
  try{
   const data=await request(`/cash/shifts/${cashShiftId}/movements`,{method:"POST",body:JSON.stringify({
    type:cashMovementType,amountMinor:cashAmount,reasonCode:cashMovementType.toUpperCase(),reason:cashReason,idempotencyKey:crypto.randomUUID()
   })});
   setCashAmount("");setCashReason("");setStatus(`Cash movement recorded: ${data.id}`);
  }catch(err){setStatus(String(err));}
 }
 async function loadShiftReport(){
  if(!cashShiftId)return;
  try{setShiftReport(await request(`/cash/shifts/${cashShiftId}/report`));}
  catch(err){setStatus(String(err));}
 }
 async function closeCashShift(){
  if(!cashShiftId||!countedCash)return;
  try{
   const data=await request(`/cash/shifts/${cashShiftId}/close`,{method:"POST",body:JSON.stringify({countedCashMinor:countedCash,approvalReason:approvalReason||null})});
   setShiftReport(data);setStatus(`Cash shift closed. Variance ${data.variance_minor} minor units.`);setCashShiftId("");
  }catch(err){setStatus(String(err));}
 }
 async function search(){
  if(!credential)return;try{const data=await request(`/pos/catalogue/search?q=${encodeURIComponent(q)}&limit=50`,{},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   const snapshot=offlineSnapshot??await window.posBridge.readOfflineSnapshot();
   const enriched=data.map((item:any)=>({...item,offlineQuote:snapshot?.items.find((cached:any)=>cached.variantId===item.variantId)?.offlineQuote}));
   setItems(enriched);setStatus(`${enriched.length} product variants found.`);
  }catch(err){
   const snapshot=offlineSnapshot??await window.posBridge.readOfflineSnapshot();
   if(!snapshot||Date.parse(snapshot.expiresAt)<=Date.now()){setStatus(`Online catalogue unavailable and no valid offline snapshot: ${String(err)}`);return;}
   const term=q.trim().toLowerCase();const data=snapshot.items.filter((item:any)=>!term||[item.name,item.sku,item.barcode,item.variantName].some((v:any)=>String(v??"").toLowerCase().includes(term)));
   setItems(data);setStatus(`Offline catalogue: ${data.length} cached variants. Snapshot expires ${new Date(snapshot.expiresAt).toLocaleString()}.`);
  }
 }
 async function addToCart(item:any){
  if(!credential)return;try{
   const data=await request("/pos/pricing/quote",{method:"POST",body:JSON.stringify({variantId:item.variantId,quantity:"1"})},
    {"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setCart(current=>current.some(x=>x.variantId===item.variantId)?current.map(x=>x.variantId===item.variantId?{...x,quantity:String(Number(x.quantity)+1),quote:data}:x):[...current,{...item,quote:data,quantity:"1"}]);
   setStatus(`${item.name} added to cart.`);
  }catch(err){
   const snapshot=offlineSnapshot??await window.posBridge.readOfflineSnapshot();
   if(!snapshot||Date.parse(snapshot.expiresAt)<=Date.now()||!item.offlineQuote){setStatus(`Cannot add item offline without a valid cached price: ${String(err)}`);return;}
   const quote={total_minor:String(item.offlineQuote.totalMinor),currency_code:item.offlineQuote.currencyCode,offline:true};
   setCart(current=>current.some(x=>x.variantId===item.variantId)?current.map(x=>x.variantId===item.variantId?{...x,quantity:String(Number(x.quantity)+1),quote:{...quote,total_minor:(BigInt(quote.total_minor)+BigInt(x.quote.total_minor)).toString()}}:x):[...current,{...item,quote,quantity:"1",offlineOnly:true}]);
   setStatus(`${item.name} added using cached offline price. Sale remains provisional until server reconciliation.`);
  }
 }
 async function updateCartQuantity(variantId:string,quantity:string){
  if(!credential)return;if(!/^\d{1,9}(\.\d{1,3})?$/.test(quantity)||Number(quantity)<=0){setStatus("Quantity must be greater than zero.");return;}
  const line=cart.find(x=>x.variantId===variantId);if(!line)return;
  try{const quote=await request("/pos/pricing/quote",{method:"POST",body:JSON.stringify({variantId,quantity})},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setCart(current=>current.map(x=>x.variantId===variantId?{...x,quantity,quote}:x));setQuotePreview(null);
  }catch(err){
   const line=cart.find(x=>x.variantId===variantId),snapshot=offlineSnapshot??await window.posBridge.readOfflineSnapshot();
   if(!snapshot||Date.parse(snapshot.expiresAt)<=Date.now()||!line?.offlineQuote||!/^\\d+$/.test(quantity)){setStatus(`Offline quantity edit requires an unexpired snapshot and whole-unit quantity: ${String(err)}`);return;}
   const total=(BigInt(line.offlineQuote.totalMinor)*BigInt(quantity)).toString();
   setCart(current=>current.map(x=>x.variantId===variantId?{...x,quantity,offlineOnly:true,quote:{total_minor:total,currency_code:line.offlineQuote.currencyCode,offline:true}}:x));
   setQuotePreview(null);setStatus("Quantity updated using cached unit price. Server will revalidate before posting.");
  }
 }
 async function holdCurrentSale(){
  if(!credential||!cart.length||!warehouseId||!stockLocationId)return;
  try{const data=await request("/billing/held-sales",{method:"POST",body:JSON.stringify({idempotencyKey:crypto.randomUUID(),cart:{warehouseId,stockLocationId,customerReference:customerReference||null,promotionCode:promotionCode||null,lines:cart.map(x=>({variantId:x.variantId,quantity:x.quantity,name:x.name,sku:x.sku}))}})},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setCart([]);setQuotePreview(null);await loadHeldSales();setStatus(`Sale held as #${data.hold_number}. Stock was not reserved.`);
  }catch(err){setStatus(String(err));}
 }
 async function loadHeldSales(){if(!credential)return;try{setHeldSales(await request("/billing/held-sales",{}, {"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId}));}catch(err){setStatus(String(err));}}
 async function resumeSale(id:string){if(!credential)return;try{const data=await request(`/billing/held-sales/${id}/resume`,{method:"POST"},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   const next=data.cart;setWarehouseId(next.warehouseId);setStockLocationId(next.stockLocationId);setCustomerReference(next.customerReference??"");setPromotionCode(next.promotionCode??"");
   const rebuilt=[];for(const l of next.lines){const found=items.find(x=>x.variantId===l.variantId);if(!found)continue;const quote=await request("/pos/pricing/quote",{method:"POST",body:JSON.stringify({variantId:l.variantId,quantity:l.quantity})},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});rebuilt.push({...found,quantity:l.quantity,quote});}
   setCart(rebuilt);await loadHeldSales();setStatus("Held sale resumed. Prices are refreshed from the server; review before payment.");
  }catch(err){setStatus(String(err));}}
 async function loadBillHistory(){if(!credential)return;try{setBillHistory(await request("/billing/history?limit=50",{}, {"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId}));}catch(err){setStatus(String(err));}}
 async function searchCustomers(){if(!credential)return;try{setCustomerMatches(await request(`/billing/customers/search?q=${encodeURIComponent(customerQuery)}`,{}, {"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId}));}catch(err){setStatus(String(err));}}
 const cartTotal=cart.reduce((sum,line)=>sum+BigInt(line.quote.total_minor),0n);

 async function loadCustomerLoyalty(points?:string){
  if(!credential||!customerReference.trim())return;
  try{const query=points?"?points="+encodeURIComponent(points):"";
   const data=await request("/billing/customers/"+encodeURIComponent(customerReference.trim())+"/loyalty"+query,{},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setCustomerLoyalty(data);
  }catch(err){setCustomerLoyalty(null);setStatus("Customer loyalty unavailable: "+String(err));}
 }
 async function loadCustomerCreditNotes(){
  if(!credential||!customerReference.trim())return;
  try{
   const result=await request(`/billing/customers/${encodeURIComponent(customerReference.trim())}/credit-notes?storeId=${encodeURIComponent(credential.storeId)}`);
   setCustomerCreditBalances(result.balances??[]);
   setCustomerCreditNotes((result.notes??[]).filter((x:any)=>["issued","partially_redeemed"].includes(x.status)&&BigInt(x.remaining_minor)>0n));
  }catch(err){setStatus(`Unable to load customer credit notes: ${String(err)}`);}
 }
 async function loadPaymentReconciliation(){
  if(!token||reconciliationBusy)return;setReconciliationBusy(true);
  try{
   const statusQuery=reconciliationFilter==="all"?"":`?status=${reconciliationFilter}`;
   const [provider,recovery,lateCaptures]=await Promise.all([
    request(`/billing/payment-reconciliation${statusQuery}`),
    request(`/billing/pending-payment-recovery${statusQuery}`),
    request("/billing/payment-capture-recovery-obligations?limit=100")
   ]);
   setReconciliationCases(provider??[]);setRecoveryCases(recovery??[]);setLateCaptureObligations(lateCaptures??[]);
   setStatus(`Loaded ${(provider??[]).length} provider cases, ${(recovery??[]).length} partial-payment cases and ${(lateCaptures??[]).length} late-capture refund obligations.`);
  }catch(err){setStatus(`Unable to load payment reconciliation queue: ${String(err)}`);}
  finally{setReconciliationBusy(false);}
 }
 async function retryLateCaptureRefund(obligationId:string){
  const reason=(lateCaptureRetryNotes[obligationId]??"").trim();if(reason.length<5){setStatus("Enter a recovery reason of at least 5 characters.");return;}
  try{const data=await request(`/billing/late-capture-refunds/${obligationId}/retry`,{method:"POST",body:JSON.stringify({idempotencyKey:crypto.randomUUID(),reason})});
   setStatus(`Refund retry ${data.retryNumber} authorized. Provider dispatch is queued; confirmation still requires a signed callback.`);
   setLateCaptureRetryNotes(v=>({...v,[obligationId]:""}));
   const fresh=await request("/billing/payment-capture-recovery-obligations?limit=100");setLateCaptureObligations(fresh??[]);
  }catch(err){setStatus(String(err));}
 }
 async function loadReconciliationEvents(caseType?:"provider_capture"|"partial_payment_recovery",caseId?:string){
  try{
   const params=new URLSearchParams({limit:"100"});if(caseType)params.set("caseType",caseType);if(caseId)params.set("caseId",caseId);
   setReconciliationEvents(await request(`/billing/payment-reconciliation/events?${params.toString()}`)??[]);
   setEventCase(caseType&&caseId?{caseType,caseId}:null);
  }catch(err){setStatus(`Unable to load reconciliation audit history: ${String(err)}`);}
 }
 async function resolveProviderCapture(caseId:string,outcome:"resolved"|"rejected"){
  const note=(resolutionNotes[caseId]??"").trim();if(note.length<5){setStatus("Enter a resolution note of at least five characters.");return;}
  try{await request(`/billing/payment-reconciliation/${caseId}/resolve`,{method:"POST",body:JSON.stringify({outcome,note,reference:resolutionRefs[caseId]?.trim()||null})});
   setResolutionNotes(v=>({...v,[caseId]:""}));setResolutionRefs(v=>({...v,[caseId]:""}));await loadPaymentReconciliation();await loadReconciliationEvents("provider_capture",caseId);
   setStatus(`Provider capture case ${outcome}. Audit event recorded.`);
  }catch(err){setStatus(`Resolution not confirmed: ${String(err)}. Check recent MFA and permissions.`);}
 }
 async function resolvePartialRecovery(caseId:string,outcome:"resolved"|"rejected"){
  const note=(resolutionNotes[caseId]??"").trim();if(note.length<5){setStatus("Enter a resolution note of at least five characters.");return;}
  try{await request(`/billing/pending-payment-recovery/${caseId}/resolve`,{method:"POST",body:JSON.stringify({outcome,note})});
   setResolutionNotes(v=>({...v,[caseId]:""}));await loadPaymentReconciliation();await loadReconciliationEvents("partial_payment_recovery",caseId);
   setStatus(`Partial-payment recovery case ${outcome}. Audit event recorded.`);
  }catch(err){setStatus(`Recovery decision not confirmed: ${String(err)}. Check recent MFA and permissions.`);}
 }
 async function resumePartialRecovery(caseId:string){
  const note=(resolutionNotes[caseId]??"").trim();if(note.length<5){setStatus("Enter a reservation-resume note of at least five characters.");return;}
  try{await request(`/billing/pending-payment-recovery/${caseId}/resume`,{method:"POST",body:JSON.stringify({note})});
   setResolutionNotes(v=>({...v,[caseId]:""}));await loadPaymentReconciliation();await loadReconciliationEvents("partial_payment_recovery",caseId);
   setStatus("Reservation resumed. Recovery case and audit history updated.");
  }catch(err){setStatus(`Reservation resume not confirmed: ${String(err)}. Check recent MFA and stock eligibility.`);}
 }
 async function issueCustomerCredit(){
  if(!credential||!creditIssueAdjustmentId.trim()||!creditIssueAmount.trim()||!creditIssueReason.trim())return;
  try{
   const result=await request("/billing/customer-credit-notes",{method:"POST",body:JSON.stringify({
    adjustmentId:creditIssueAdjustmentId.trim(),amountMinor:creditIssueAmount.trim(),
    idempotencyKey:creditIssueKey,reason:creditIssueReason.trim()
   })});
   setCreditIssueKey(crypto.randomUUID());setCreditIssueAdjustmentId("");setCreditIssueAmount("");setCreditIssueReason("");
   setStatus(`Customer credit note ${result.id} issued for ${result.amount} ${result.currency_code} minor units.`);
   if(customerReference.trim())void loadCustomerCreditNotes();
  }catch(err){setStatus(`Credit note not confirmed. Retry will reuse the same idempotency key. ${String(err)}`);}
 }
 async function offlineCashCheckout(){
  if(!credential||!cart.length||!warehouseId||!stockLocationId||!cashShiftId||offlineSaleBusy)return;
  const snapshot=offlineSnapshot??await window.posBridge.readOfflineSnapshot();
  if(!snapshot||Date.parse(snapshot.expiresAt)<=Date.now()){setStatus("Offline checkout blocked: refresh the offline catalogue snapshot while online.");return;}
  if(promotionCode.trim()||tenderRows.some(row=>row.method!=="cash")){setStatus("Offline checkout supports cash only and no promotions. Remove external tenders/promotions.");return;}
  if(cart.some(line=>!/^\\d+$/.test(String(line.quantity))||!snapshot.items.some((item:any)=>item.variantId===line.variantId))){setStatus("Offline checkout requires whole-unit quantities and every item in the saved snapshot.");return;}
  const pricedLines=cart.map(line=>{
   const cached=snapshot.items.find((item:any)=>item.variantId===line.variantId);
   const unit=BigInt(String(cached.offlineQuote.totalMinor)),quantity=BigInt(String(line.quantity));
   return {line,unitTotalMinor:unit.toString(),lineTotalMinor:(unit*quantity).toString()};
  });
  const total=pricedLines.reduce((sum,item)=>sum+BigInt(item.lineTotalMinor),0n).toString();
  if(BigInt(total)<=0n){setStatus("Offline sale total must be positive.");return;}
  setOfflineSaleBusy(true);
  try{
   const event=await window.posBridge.enqueueSyncEvent({eventType:"pos.offline_cash_sale",payload:{
    storeId:credential.storeId,warehouseId,stockLocationId,snapshotVersion:snapshot.snapshotVersion,
    snapshotGeneratedAt:snapshot.generatedAt,snapshotExpiresAt:snapshot.expiresAt,currencyCode:snapshot.currencyCode,cashShiftId,
    lines:pricedLines.map(item=>({variantId:item.line.variantId,quantity:String(item.line.quantity),
      snapshotUnitTotalMinor:item.unitTotalMinor,snapshotLineTotalMinor:item.lineTotalMinor})),
    snapshotTotalMinor:total,cashTenderMinor:total,customerReference:customerReference.trim()||null
   }});
   try{await window.posBridge.printReceipt({title:"OFFLINE PROVISIONAL SALE",lines:pricedLines.map(item=>({name:item.line.name,quantity:String(item.line.quantity),amount:(Number(item.lineTotalMinor)/100).toFixed(2)})),footer:`NOT A TAX INVOICE · PENDING SYNC · ${event.eventId.slice(0,12)}`});}
   catch(printError){setStatus(`Offline sale queued but provisional receipt printing failed: ${String(printError)}`);}
   setCart([]);setQuotePreview(null);setPromotionCode("");setCheckoutKey(crypto.randomUUID());
   await refreshSyncSummary();setStatus(`Offline cash sale queued as provisional event ${event.eventId}. It is not yet a posted bill; sync and server reconciliation are required.`);
  }catch(err){setStatus(`Offline sale was not queued: ${String(err)}`);}
  finally{setOfflineSaleBusy(false);}
 }
 async function checkout(){
  if(!credential||!cart.length||!warehouseId||!stockLocationId||checkoutBusy)return;
  if(loyaltyRedeemPoints.trim()&&!/^[1-9][0-9]{0,11}$/.test(loyaltyRedeemPoints.trim())){setStatus("Enter a valid positive whole number of loyalty points.");return;}
  if(loyaltyRedeemPoints.trim()&&!customerReference.trim()){setStatus("Select a customer before redeeming loyalty points.");return;}
  setCheckoutBusy(true);
  try{
   const lines=cart.map(line=>({variantId:line.variantId,quantity:line.quantity}));
   const quote=await request("/billing/quote",{method:"POST",body:JSON.stringify({lines,promotionCode:promotionCode.trim()||null,customerReference:customerReference.trim()||null,loyaltyPointsToRedeem:loyaltyRedeemPoints.trim()||null})},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setQuotePreview(quote);
   const submittedTenders=tenderRows.map(row=>({
    method:row.method,
    amountMinor:row.amountMinor.trim()|| (tenderRows.length===1?String(quote.totalMinor):""),
    ...(row.method==="cash"||row.method==="store_credit"?{}:{providerCode:row.providerCode.trim()}),
    ...(row.method==="store_credit"?{storeCreditNoteId:row.creditNoteId}:{ }),
    idempotencyKey:row.id
   }));
   if(submittedTenders.some(t=>!/^\d{1,14}$/.test(t.amountMinor)||BigInt(t.amountMinor)<=0n))
    throw new Error("Each tender must have a positive amount in minor units.");
   if(submittedTenders.some(t=>t.method!=="cash"&&t.method!=="store_credit"&&!t.providerCode))
    throw new Error("Select a provider code for every external tender.");
   if(tenderRows.some(row=>row.method==="store_credit"&&!row.creditNoteId.trim()))
    throw new Error("Select a customer credit note for every store-credit tender.");
   const tenderSum=submittedTenders.reduce((sum,t)=>sum+BigInt(t.amountMinor),0n);
   if(tenderSum!==BigInt(String(quote.totalMinor)))
    throw new Error("Tender amounts must exactly equal the server-quoted bill total.");
   const result=await request("/billing/checkout",{method:"POST",body:JSON.stringify({
    warehouseId,stockLocationId,idempotencyKey:checkoutKey,promotionCode:promotionCode.trim()||null,customerReference:customerReference.trim()||null,
    loyaltyPointsToRedeem:loyaltyRedeemPoints.trim()||null,lines,tenders:submittedTenders
   })},{"x-pos-terminal-id":credential.terminalId,"x-pos-terminal-secret":credential.terminalSecret,"x-store-id":credential.storeId});
   setCart([]);setPromotionCode("");setQuotePreview(null);setLoyaltyRedeemPoints("");setCustomerLoyalty(null);setCheckoutKey(crypto.randomUUID());
   setTenderRows([{id:crypto.randomUUID(),method:"cash",amountMinor:"",providerCode:"",creditNoteId:""}]);
   if(customerReference.trim())void loadCustomerCreditNotes();
   setStatus(`Bill ${result.bill.bill_number} ${result.bill.status}. Total ${result.bill.total_minor} minor units; paid ${result.bill.paid_minor}, balance ${result.bill.balance_minor}.`);
   try{
    const receiptData=await request(`/billing/bills/${result.bill.id}/receipt`);
    setReceipt(receiptData);
   }catch(receiptError){setStatus(`Bill ${result.bill.bill_number} posted; receipt lookup failed: ${String(receiptError)}`);}
  }catch(err){setStatus(`Checkout not confirmed. Retry will reuse the same idempotency key. ${String(err)}`);}
  finally{setCheckoutBusy(false);}
 }
 useEffect(()=>{
  if(!credential||!token)return;
  const retry=()=>{if(navigator.onLine)void syncPendingEvents();};
  window.addEventListener("online",retry);
  const timer=window.setInterval(retry,30000);
  return ()=>{window.removeEventListener("online",retry);window.clearInterval(timer);};
 },[credential,token,syncBusy]);
 return <main>
  <header><div><small>SUPERMARKET SAAS</small><h1>Point of Sale</h1></div><span>{runtime?.platform??"Desktop"} · v{runtime?.appVersion??"—"}</span></header>
  <section className="panel">
   <h2>Store and staff session</h2>
   <div className="grid">
    <label>API base URL<input value={api} onChange={e=>setApi(e.target.value)}/></label>
    <label>Tenant slug<input value={tenant} onChange={e=>setTenant(e.target.value)}/></label>
    <label>Store ID<input value={store} onChange={e=>setStore(e.target.value)}/></label>
    <label>Staff email / phone<input value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
   </div>
   <div className="actions"><button onClick={login}>Sign in</button><button className="secondary" onClick={connectSaved}>Load saved terminal</button></div>
  </section>
  <section className="panel">
   <h2>Terminal registration</h2>
   <div className="grid"><label>Terminal code<input value={terminalCode} onChange={e=>setTerminalCode(e.target.value)}/></label>
   <label>Display name<input value={terminalName} onChange={e=>setTerminalName(e.target.value)}/></label></div>
   <button onClick={register} disabled={!token||!tenant||!store}>Register this device</button>
   {credential&&<p className="success">Connected terminal: {credential.terminalId} · Store: {credential.storeId}</p>}
  </section>
  <section className="panel">
   <h2>Offline synchronization</h2>
   <p>Local journal: <strong>{syncSummary.pending}</strong> pending event(s) · Last sequence: {syncSummary.lastSequence} · {syncSummary.encrypted?"Encrypted at rest":"Secure storage unavailable"} · {Math.round((syncSummary.journalBytes??0)/1024)} KB</p>
   <p>Offline snapshot: {offlineSnapshot?`${offlineSnapshot.items.length} variants · expires ${new Date(offlineSnapshot.expiresAt).toLocaleString()}`:"Not saved"}</p>
   <div className="actions"><button className="secondary" onClick={loadOfflineConflicts}>Review offline sale conflicts</button></div>
   {offlineConflicts.map(conflict=><div className="notice" key={conflict.conflictId}><strong>{conflict.code}</strong><p>Event {conflict.eventId}</p><pre>{JSON.stringify(conflict.details,null,2)}</pre><button className="secondary" onClick={()=>dismissOfflineConflict(conflict.conflictId)}>Dismiss with MFA audit</button></div>)}
   <div className="actions"><button className="secondary" onClick={refreshOfflineSnapshot} disabled={!credential||!token||!warehouseId||!stockLocationId||offlineSnapshotBusy}>{offlineSnapshotBusy?"Refreshing…":"Refresh encrypted catalogue snapshot"}</button><button className="secondary" onClick={loadOfflineSnapshot}>Load saved snapshot</button><button className="secondary" onClick={compactOfflineJournal}>Compact local queue</button></div>
   <div className="actions">
    <button className="secondary" onClick={queueSyncDiagnostic}>Queue offline diagnostic event</button>
    <button onClick={syncPendingEvents} disabled={!credential||!token||syncBusy}>{syncBusy?"Syncing…":"Sync pending events"}</button>
    <button className="secondary" onClick={refreshSyncSummary}>Refresh queue</button>
   </div>
   <p>Offline events are encrypted using operating-system secure storage and fsync-backed before acknowledgement. The cached catalogue/price snapshot expires after four hours. Offline cash checkout creates a provisional local sale event only; it is not an official bill until server reconciliation. Card/UPI success is never inferred offline.</p>
  </section>
  <section className="panel">
   <h2>Hardware devices</h2>
   <p>Devices are configured on this POS terminal. USB discovery is best-effort; detected devices must be identified and assigned before production use.</p>
   <div className="actions">
    <button className="secondary" onClick={loadHardware}>Discover / load devices</button>
    <button onClick={saveHardware} disabled={hardwareBusy}>Save device configuration</button>
    <button className="secondary" onClick={printTestReceipt}>OS print test</button>
    <button className="secondary" onClick={printEscPosTest}>ESC/POS test</button>
    <button className="secondary" onClick={kickDrawerTest}>Kick cash drawer</button>
    <button className="secondary" onClick={readScaleHardware}>Read weighing scale</button>
   </div>
   <div className="actions">
    <button className="secondary" onClick={()=>addHardware("barcode_scanner","keyboard_wedge")}>Add barcode scanner</button>
    <button className="secondary" onClick={()=>addHardware("receipt_printer","os_printer")}>Add receipt printer</button>
    <button className="secondary" onClick={()=>addHardware("cash_drawer","os_printer")}>Add cash drawer</button>
    <button className="secondary" onClick={()=>addHardware("weighing_scale","serial")}>Add weighing scale</button>
    <button className="secondary" onClick={()=>addHardware("payment_terminal","network")}>Add payment terminal</button>
   </div>
   {hardware.map(device=><div className="grid" key={device.id}>
    <label>Device name<input value={device.name} onChange={e=>setHardware(current=>current.map(x=>x.id===device.id?{...x,name:e.target.value}:x))}/></label>
    <label>Type<select value={device.type} onChange={e=>setHardware(current=>current.map(x=>x.id===device.id?{...x,type:e.target.value as HardwareDevice["type"]}:x))}>
     <option value="barcode_scanner">Barcode scanner</option><option value="receipt_printer">Receipt printer</option><option value="cash_drawer">Cash drawer</option><option value="weighing_scale">Weighing scale</option><option value="payment_terminal">Payment terminal</option></select></label>
    <label>Connection<select value={device.connection} onChange={e=>setHardware(current=>current.map(x=>x.id===device.id?{...x,connection:e.target.value as HardwareDevice["connection"]}:x))}>
     <option value="usb">USB</option><option value="serial">Serial</option><option value="network">Network</option><option value="keyboard_wedge">Keyboard wedge</option><option value="os_printer">OS printer</option></select></label>
    {device.type==="receipt_printer"&&device.connection==="network"&&<label>Private network host<input value={device.config?.host??""} onChange={e=>updateHardwareConfig(device.id,"host",e.target.value)} placeholder="192.168.1.50"/></label>}
    {device.type==="receipt_printer"&&device.connection==="network"&&<label>TCP port<input value={device.config?.port??"9100"} onChange={e=>updateHardwareConfig(device.id,"port",e.target.value)}/></label>}
    {(device.type==="receipt_printer"||device.type==="weighing_scale")&&device.connection==="serial"&&<label>Serial device path<input value={device.config?.devicePath??""} onChange={e=>updateHardwareConfig(device.id,"devicePath",e.target.value)} placeholder="/dev/ttyUSB0 or /dev/cu.usbserial"/></label>}
    {(device.type==="receipt_printer"||device.type==="weighing_scale")&&device.connection==="serial"&&<label>Baud rate<input value={device.config?.baudRate??"9600"} onChange={e=>updateHardwareConfig(device.id,"baudRate",e.target.value)}/></label>}
    {device.type==="receipt_printer"&&<label>Receipt columns<select value={device.config?.columns??"32"} onChange={e=>updateHardwareConfig(device.id,"columns",e.target.value)}><option value="32">32 columns</option><option value="42">42 columns</option></select></label>}
    {device.type==="weighing_scale"&&<><label>Scale unit<select value={device.config?.unit??"kg"} onChange={e=>updateHardwareConfig(device.id,"unit",e.target.value)}><option value="kg">Kilograms</option><option value="g">Grams</option></select></label>
     <label>Scale protocol<select value={device.config?.protocol??"line_decimal"} onChange={e=>updateHardwareConfig(device.id,"protocol",e.target.value)}><option value="line_decimal">Line decimal</option></select></label>
     <label>Calibration factor<input value={device.config?.calibrationFactor??"1"} onChange={e=>updateHardwareConfig(device.id,"calibrationFactor",e.target.value)}/></label>
     <label>Offset (kg)<input value={device.config?.offsetKg??"0"} onChange={e=>updateHardwareConfig(device.id,"offsetKg",e.target.value)}/></label>
     <label>Tare offset (kg)<input value={device.config?.tareKg??"0"} onChange={e=>updateHardwareConfig(device.id,"tareKg",e.target.value)}/></label>
     <label>Stable samples<input value={device.config?.stableSamples??"3"} onChange={e=>updateHardwareConfig(device.id,"stableSamples",e.target.value)}/></label>
     <label>Stability tolerance (kg)<input value={device.config?.toleranceKg??"0.005"} onChange={e=>updateHardwareConfig(device.id,"toleranceKg",e.target.value)}/></label></>}
    {device.type==="cash_drawer"&&<label>Drawer pulse pin<input value={device.config?.drawerPin??"0"} onChange={e=>updateHardwareConfig(device.id,"drawerPin",e.target.value)}/></label>}
    <label><input type="checkbox" checked={device.enabled} onChange={e=>setHardware(current=>current.map(x=>x.id===device.id?{...x,enabled:e.target.checked}:x))}/> Enabled</label>
    <button className="secondary" onClick={()=>setHardware(current=>current.filter(x=>x.id!==device.id))}>Remove</button>
   </div>)}
   <pre>{hardwareDiscovery||"Select Discover / load devices to inspect connected USB devices."}</pre>
   <div className="grid">
    <label>Barcode scanner input (keyboard wedge)<input value={barcode} onChange={e=>setBarcode(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void lookupBarcode();}} placeholder="Scan barcode and press Enter"/></label>
    <label>Scale weight (kg)<input value={scaleWeight} onChange={e=>setScaleWeight(e.target.value)} placeholder="Use Read weighing scale for configured serial device"/></label>
   </div>
   <p>ESC/POS raw printing and drawer pulse use a configured private-LAN printer. Serial scales use a configurable line-decimal protocol with unit conversion, calibration and stable-sample checks. Vendor-specific barcode protocols and payment terminal SDKs remain separate adapters.</p>
  </section>
  <section className="panel">
   <h2>Cash drawer and cashier shift</h2>
   <div className="grid">
    <label>Cash drawer ID<input value={drawerId} onChange={e=>setDrawerId(e.target.value)} placeholder="Create drawer in admin first"/></label>
    <label>Opening float (minor units)<input value={openingFloat} onChange={e=>setOpeningFloat(e.target.value)}/></label>
   </div>
   <div className="actions"><button className="secondary" onClick={restoreCashShift} disabled={!credential||!token}>Restore open shift</button>
    {!cashShiftId&&<button onClick={openCashShift} disabled={!credential||!token||!drawerId}>Open cashier shift</button>}</div>
   {cashShiftId&&<p className="success">Open shift: {cashShiftId}</p>}
   <div className="grid">
    <label>Movement type<select value={cashMovementType} onChange={e=>setCashMovementType(e.target.value as any)}><option value="cash_in">Cash in</option><option value="cash_out">Cash out</option><option value="safe_drop">Safe drop</option></select></label>
    <label>Amount (minor units)<input value={cashAmount} onChange={e=>setCashAmount(e.target.value)}/></label>
    <label>Reason<input value={cashReason} onChange={e=>setCashReason(e.target.value)}/></label>
   </div>
   <div className="actions"><button className="secondary" onClick={recordCashMovement} disabled={!cashShiftId||!cashAmount||cashAmount==="0"||!cashReason}>Record cash movement</button><button className="secondary" onClick={loadShiftReport} disabled={!cashShiftId}>Refresh shift report</button></div>
   <div className="grid"><label>Counted cash at close (minor units)<input value={countedCash} onChange={e=>setCountedCash(e.target.value)}/></label>
    <label>Supervisor variance reason (required if variance)<input value={approvalReason} onChange={e=>setApprovalReason(e.target.value)}/></label></div>
   <button onClick={closeCashShift} disabled={!cashShiftId||!countedCash}>Close shift and reconcile</button>
   {shiftReport&&<p>Shift status: {shiftReport.status} · Expected: {shiftReport.expected_cash_minor??"Open"} · Counted: {shiftReport.counted_cash_minor??"—"} · Variance: {shiftReport.variance_minor??"—"}</p>}
  </section>
  <section className="panel reconciliation-panel">
   <div className="section-heading"><div><h2>Payment reconciliation and recovery</h2><p className="muted">Review late captures, provider conflicts and expired partial-payment bills. Every decision requires backend permission and recent MFA.</p></div>
    <div className="actions"><select aria-label="Reconciliation status" value={reconciliationFilter} onChange={e=>setReconciliationFilter(e.target.value as typeof reconciliationFilter)}><option value="open">Open cases</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option><option value="all">All statuses</option></select><button onClick={loadPaymentReconciliation} disabled={!token||reconciliationBusy}>{reconciliationBusy?"Loading…":"Refresh queue"}</button></div>
   </div>
   <h3>Provider capture conflicts ({reconciliationCases.length})</h3>
   {!reconciliationCases.length&&<p className="muted">No provider capture cases for this filter.</p>}
   {reconciliationCases.map((c:any)=><article className="reconciliation-card" key={c.id}>
    <div className="case-title"><strong>{c.billNumber??c.billId} · {c.providerCode}</strong><span className={`status status-${c.status}`}>{c.status}</span></div>
    <div className="case-facts"><span>Bill: {c.billStatus}</span><span>Tender: {c.tenderStatus}</span><span>Amount: {c.amountMinor} {c.currencyCode}</span><span>Reason: {c.reason}</span><span>Created: {new Date(c.createdAt).toLocaleString()}</span></div>
    <div className="case-facts"><span>Event: {c.providerEventId}</span><span>Provider ref: {c.providerReference}</span><span>Snapshot: {c.providerSnapshotStatus??"Not checked"}</span><span>Snapshot checked: {c.providerCheckedAt?new Date(c.providerCheckedAt).toLocaleString():"—"}</span><span>Attempts: {c.providerAttemptCount??0}</span></div>
    {c.providerLastErrorCode&&<p className="muted">Last provider check: {c.providerLastErrorCode}</p>}
    {c.status==="open"&&<><label>Resolution note<input value={resolutionNotes[c.id]??""} onChange={e=>setResolutionNotes(v=>({...v,[c.id]:e.target.value}))} placeholder="Explain evidence reviewed and decision (min 5 chars)"/></label><label>Bank/provider reference (optional)<input value={resolutionRefs[c.id]??""} onChange={e=>setResolutionRefs(v=>({...v,[c.id]:e.target.value}))} placeholder="External reference"/></label><div className="actions"><button onClick={()=>void resolveProviderCapture(c.id,"resolved")}>Resolve case</button><button className="secondary" onClick={()=>void resolveProviderCapture(c.id,"rejected")}>Reject case</button></div></>}
    {c.resolutionNote&&<p>Decision: {c.resolutionNote} {c.resolutionReference?`· Ref ${c.resolutionReference}`:""}</p>}
    <button className="secondary" onClick={()=>void loadReconciliationEvents("provider_capture",c.id)}>View audit history</button>
   </article>)}
   <h3>Late capture refund obligations ({lateCaptureObligations.length})</h3>
   {!lateCaptureObligations.length&&<p className="muted">No verified late-capture refund obligations.</p>}
   {lateCaptureObligations.map((o:any)=><article className="reconciliation-card" key={o.id}>
    <div className="case-title"><strong>{o.billNumber??o.billId} · {o.providerCode}</strong><span className={`status status-${o.refundDispatchStatus??o.status??"open"}`}>{o.refundDispatchStatus==="confirmed"?"Refund confirmed":o.refundDispatchStatus==="failed"?"Refund failed":o.status==="refund_confirmed"?"Refund confirmed":o.status==="refund_failed"?"Refund failed":"Refund due"}</span></div>
    <div className="case-facts"><span>Bill: {o.billStatus}</span><span>Tender: {o.tenderStatus}</span><span>Captured amount: {o.amountMinor} {o.currencyCode}</span><span>Provider reference: {o.providerReference}</span><span>Event: {o.providerEventId}</span><span>Recorded: {new Date(o.createdAt).toLocaleString()}</span></div>
    <div className="case-facts"><span>Refund dispatch: {o.refundDispatchStatus??"Not queued"}</span><span>Dispatch attempts: {o.refundDispatchAttempts??0}</span><span>Refund provider ref: {o.refundProviderReference??"—"}</span><span>Submitted: {o.refundDispatchedAt?new Date(o.refundDispatchedAt).toLocaleString():"—"}</span><span>Confirmed: {o.refundConfirmedAt?new Date(o.refundConfirmedAt).toLocaleString():"Not confirmed"}</span></div>
    {o.refundDispatchErrorCode&&<p className="muted">Dispatch status detail: {o.refundDispatchErrorCode}</p>}
    <p className="muted">Verified signed capture received after bill closure or reservation expiry. Stock was not issued and no sale journal was posted. Provider acceptance is not refund confirmation. A signed confirmation clears customer refunds payable; a signed failure keeps the customer refund due for operator recovery. Unknown provider outcomes cannot be retried until reconciliation or a definitive failure.</p>
    {(o.refundDispatchStatus==="failed"||o.refundDispatchStatus==="rejected")&&Number(o.refundDispatchAttempts??0)<10&&<><label>Recovery reason<input value={lateCaptureRetryNotes[o.id]??""} onChange={e=>setLateCaptureRetryNotes(v=>({...v,[o.id]:e.target.value}))} placeholder="Explain why a new refund attempt is safe (min 5 chars)"/></label><button onClick={()=>void retryLateCaptureRefund(o.id)}>Authorize controlled refund retry</button></>}
    <button className="secondary" onClick={()=>void loadReconciliationEvents("provider_capture",o.reconciliationCaseId)}>View related audit history</button>
   </article>)}
   <h3>Expired partial-payment recovery ({recoveryCases.length})</h3>
   {!recoveryCases.length&&<p className="muted">No partial-payment recovery cases for this filter.</p>}
   {recoveryCases.map((c:any)=><article className="reconciliation-card" key={c.id}>
    <div className="case-title"><strong>{c.billNumber??c.billId}</strong><span className={`status status-${c.status}`}>{c.status}</span></div>
    <div className="case-facts"><span>Bill: {c.billStatus}</span><span>Paid: {c.paidMinor} {c.currencyCode}</span><span>Balance: {c.balanceMinor} {c.currencyCode}</span><span>Total: {c.totalMinor} {c.currencyCode}</span><span>Reason: {c.reason}</span><span>Created: {new Date(c.createdAt).toLocaleString()}</span></div>
    {c.status==="open"&&<><label>Operator note<input value={resolutionNotes[c.id]??""} onChange={e=>setResolutionNotes(v=>({...v,[c.id]:e.target.value}))} placeholder="Explain recovery action (min 5 chars)"/></label><div className="actions"><button onClick={()=>void resumePartialRecovery(c.id)}>Resume reservations</button><button className="secondary" onClick={()=>void resolvePartialRecovery(c.id,"resolved")}>Resolve</button><button className="secondary" onClick={()=>void resolvePartialRecovery(c.id,"rejected")}>Reject</button></div></>}
    {c.resolutionNote&&<p>Decision: {c.resolutionNote}</p>}
    <button className="secondary" onClick={()=>void loadReconciliationEvents("partial_payment_recovery",c.id)}>View audit history</button>
   </article>)}
   <div className="audit-history"><h3>{eventCase?`Audit history · ${eventCase.caseType.replaceAll("_"," ")}`:"Recent reconciliation audit history"}</h3>
    <button className="secondary" onClick={()=>void loadReconciliationEvents()}>Load latest 100 events</button>
    {reconciliationEvents.map((event:any)=><article className="audit-event" key={event.id}><strong>{event.action} · {event.outcome}</strong><small>{event.caseType} · {event.caseId} · {new Date(event.createdAt).toLocaleString()}</small><span>{event.note}</span>{event.reference&&<small>Reference: {event.reference}</small>}{event.evidenceSnapshot&&<small>Verified evidence: {Object.entries(event.evidenceSnapshot).map(([key,value])=>`${key}: ${String(value)}`).join(" · ")}</small>}<small>Actor: {event.actorUserId}</small></article>)}
   </div>
  </section>
  <section className="panel">
   <h2>Product lookup</h2>
   <div className="search"><input placeholder="Search product name, SKU or barcode" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==="Enter"&&void search()}/><button onClick={search} disabled={!credential}>Search</button></div>
   <div className="items">{items.map((x,i)=><article key={`${x.variantId}-${i}`}><div><strong>{x.name}</strong><small>{x.variantName||x.sku} · {x.sku} · {x.barcode||"No barcode"}</small></div><button className="secondary" onClick={()=>void addToCart(x)}>Add to cart</button></article>)}</div>
  </section>
  <section className="panel">
   <h2>Cart and cash checkout</h2>
   <div className="grid">
    <label>Store warehouse ID<input value={warehouseId} onChange={e=>setWarehouseId(e.target.value)} placeholder="Warehouse UUID"/></label>
    <label>Stock location ID<input value={stockLocationId} onChange={e=>setStockLocationId(e.target.value)} placeholder="Stock location UUID"/></label>
   </div>
   <div className="items">{cart.map(line=><article key={line.variantId}><div><strong>{line.name}</strong><small>{line.sku} · {line.quote.total_minor} minor units</small><label>Quantity<input type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>void updateCartQuantity(line.variantId,e.target.value)}/></label></div><div className="actions"><button className="secondary" onClick={()=>{setSplitCart(current=>[...current,line]);setCart(current=>current.filter(x=>x.variantId!==line.variantId));}}>Move to split cart</button><button className="secondary" onClick={()=>setCart(current=>current.filter(x=>x.variantId!==line.variantId))}>Remove</button></div></article>)}</div>
   {splitCart.length>0&&<div className="panel"><h3>Split cart</h3>{splitCart.map(line=><p key={line.variantId}>{line.name} · {line.quantity}</p>)}<button className="secondary" onClick={()=>{setCart(current=>{const map=new Map(current.map(x=>[x.variantId,x]));splitCart.forEach(x=>map.set(x.variantId,x));return [...map.values()];});setSplitCart([]);}}>Merge split cart back</button></div>}
   <div className="actions"><button className="secondary" onClick={holdCurrentSale} disabled={!cart.length}>Suspend / hold sale</button><button className="secondary" onClick={loadHeldSales}>Load held sales</button><button className="secondary" onClick={loadBillHistory}>Receipt history</button></div>
   {heldSales.map(x=><article key={x.id}>Held #{x.hold_number} · {new Date(x.held_at).toLocaleString()} <button className="secondary" onClick={()=>void resumeSale(x.id)}>Resume</button></article>)}
   {billHistory.map(x=><article key={x.id}><div><strong>{x.bill_number}</strong><small>{x.status} · {x.total_minor} {x.currency_code} · {new Date(x.created_at).toLocaleString()}</small></div><button className="secondary" onClick={async()=>{try{setReceipt(await request(`/billing/bills/${x.id}/receipt`));}catch(e){setStatus(String(e));}}}>Reprint / view</button></article>)}
   <label>Customer reference<input value={customerReference} onChange={e=>{setCustomerReference(e.target.value);setCustomerCreditNotes([]);setCustomerCreditBalances([]);setQuotePreview(null);setCustomerLoyalty(null);setLoyaltyRedeemPoints("");}} placeholder="Optional customer ID"/></label>
   <div className="search"><input value={customerQuery} onChange={e=>setCustomerQuery(e.target.value)} placeholder="Find customer by name, phone or email"/><button className="secondary" onClick={searchCustomers}>Find customer</button></div>
   {customerMatches.map(c=><button className="secondary" key={c.id} onClick={()=>{setCustomerReference(c.id);setCustomerMatches([]);setCustomerCreditNotes([]);setCustomerCreditBalances([]);setCustomerLoyalty(null);setLoyaltyRedeemPoints("");setQuotePreview(null);}}>{c.display_name} · {c.phone??c.email??c.id}</button>)}
   <div className="panel">
    <h3>Customer loyalty</h3>
    <button className="secondary" type="button" onClick={()=>void loadCustomerLoyalty()} disabled={!customerReference.trim()}>Load loyalty balance</button>
    {customerLoyalty&&<><p>{customerLoyalty.active?`Available: ${customerLoyalty.availablePoints} points · Lifetime earned: ${customerLoyalty.lifetimeEarned??"0"} · Redeemed: ${customerLoyalty.lifetimeRedeemed??"0"}`:"Loyalty is not active for this store."}</p>{customerLoyalty.active&&<><label>Points to estimate<input inputMode="numeric" pattern="[0-9]*" value={loyaltyRedeemPoints} onChange={e=>setLoyaltyRedeemPoints(e.target.value)} /></label><button className="secondary" type="button" onClick={()=>void loadCustomerLoyalty(loyaltyRedeemPoints)} disabled={!/^[1-9][0-9]{0,11}$/.test(loyaltyRedeemPoints)}>Estimate loyalty discount</button>{customerLoyalty.quote&&<p>Estimated discount: {customerLoyalty.quote.discountMinor} minor units for {customerLoyalty.quote.points} points. This is a quote only; it does not debit points or change the bill.</p>}</>}</>}
   </div>
   <button className="secondary" type="button" onClick={loadCustomerCreditNotes} disabled={!customerReference.trim()}>Load customer credit balance</button>
   {customerCreditBalances.map((balance:any)=><p key={balance.currency_code}><strong>Available store credit: {balance.available_minor} {balance.currency_code}</strong></p>)}
   <div className="panel">
    <h3>Issue customer credit note (manager approval)</h3>
    <label>Posted return adjustment ID<input value={creditIssueAdjustmentId} onChange={e=>setCreditIssueAdjustmentId(e.target.value)} placeholder="Return adjustment UUID"/></label>
    <label>Credit amount (minor units)<input inputMode="numeric" pattern="[0-9]*" value={creditIssueAmount} onChange={e=>setCreditIssueAmount(e.target.value)} placeholder="Amount to issue"/></label>
    <label>Reason<input value={creditIssueReason} onChange={e=>setCreditIssueReason(e.target.value)} placeholder="Reason for store credit"/></label>
    <button className="secondary" type="button" onClick={issueCustomerCredit} disabled={!credential||!creditIssueAdjustmentId.trim()||!creditIssueAmount.trim()||creditIssueReason.trim().length<5}>Issue credit note</button>
   </div>
   <label>Promotion / coupon code<input value={promotionCode} onChange={e=>{setPromotionCode(e.target.value);setQuotePreview(null);}} placeholder="Optional coupon code"/></label>
   <div className="panel">
    <h3>Split payment (up to 5 tenders)</h3>
    <p className="muted">Enter each payment amount in minor units. Cash and store credit are applied at checkout; UPI/card/external tenders remain pending provider confirmation.</p>
    {tenderRows.map((row,index)=><div className="grid" key={row.id}>
     <label>Payment {index+1} method<select value={row.method} onChange={e=>setTenderRows(current=>current.map(x=>x.id===row.id?{...x,method:e.target.value as typeof x.method}:x))}>
      <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="external">External</option><option value="store_credit">Store credit</option>
     </select></label>
     <label>Amount (minor units)<input inputMode="numeric" pattern="[0-9]*" value={row.amountMinor} onChange={e=>setTenderRows(current=>current.map(x=>x.id===row.id?{...x,amountMinor:e.target.value}:x))} placeholder={tenderRows.length===1?"Leave blank to pay full total":"Required"}/></label>
     {row.method!=="cash"&&row.method!=="store_credit"&&<label>Provider code<input value={row.providerCode} onChange={e=>setTenderRows(current=>current.map(x=>x.id===row.id?{...x,providerCode:e.target.value}:x))} placeholder="Configured provider code"/></label>}
     {row.method==="store_credit"&&<label>Credit note<select value={row.creditNoteId} onChange={e=>setTenderRows(current=>current.map(x=>x.id===row.id?{...x,creditNoteId:e.target.value}:x))}>
      <option value="">Select a customer credit note</option>{customerCreditNotes.map((note:any)=><option key={note.id} value={note.id}>{note.id.slice(0,8)} · {note.remaining_minor} {note.currency_code} available</option>)}
     </select></label>}
     {tenderRows.length>1&&<button className="secondary" type="button" onClick={()=>setTenderRows(current=>current.filter(x=>x.id!==row.id))}>Remove payment</button>}
    </div>)}
    <button className="secondary" type="button" disabled={tenderRows.length>=5} onClick={()=>setTenderRows(current=>[...current,{id:crypto.randomUUID(),method:"cash",amountMinor:"",providerCode:"",creditNoteId:""}])}>Add another payment</button>
   </div>
   <p><strong>Estimated cart total: {cartTotal.toString()} minor units</strong></p>
   {quotePreview&&<p className="success">Server quote · Discount {quotePreview.discountMinor} · Tax {quotePreview.taxMinor} · Pay {quotePreview.totalMinor} {quotePreview.currencyCode}</p>}
   <button onClick={checkout} disabled={!credential||!cart.length||!warehouseId||!stockLocationId||checkoutBusy}>{checkoutBusy?"Processing…":"Complete sale online"}</button>
   <button className="secondary" onClick={offlineCashCheckout} disabled={!credential||!cart.length||!warehouseId||!stockLocationId||!cashShiftId||offlineSaleBusy||!offlineSnapshot}>{offlineSaleBusy?"Queueing…":"Queue provisional offline cash sale"}</button>
   {receipt&&<div className="actions"><p className="success">Receipt: {receipt.bill.bill_number} · {receipt.receiptState}</p><button className="secondary" onClick={exportCurrentReceiptPdf}>Export GST receipt PDF</button><button className="secondary" onClick={printCurrentReceipt}>Print receipt</button></div>}
  </section>
  <footer role="status">{status}</footer>
 </main>;
}
