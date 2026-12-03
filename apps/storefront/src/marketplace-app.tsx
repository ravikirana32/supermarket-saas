import {useEffect,useMemo,useState,type CSSProperties,type ChangeEvent} from "react";

type Store={tenantSlug:string;storeId:string;storeCode:string;slug:string;displayName:string;tagline:string|null;city:string|null;stateCode:string|null;currencyCode:string;deliveryEnabled:boolean;pickupEnabled:boolean;acceptingOrders:boolean;isOpenNow:boolean;featured:boolean};
type Product={productId:string;categoryId:string|null;variantId:string;name:string;description:string|null;sku:string;variantName:string|null;unitSymbol:string;availableQuantity:string;availability:"in_stock"|"out_of_stock";price:null|{currencyCode:string;totalMinor:string;sellingPriceMinor:string;taxMinor:string}};
type Profile={displayName:string;email:string|null;phone:string|null};
type CartLine={lineId:string;product:Product;quantity:number};
type CartEntry={store:Store;cartId:string;lines:CartLine[]};
type Order={id:string;orderNumber:string;status:string;paymentStatus?:string;totalMinor?:string;currencyCode?:string;createdAt?:string};
const api=(import.meta.env.VITE_API_BASE_URL??"http://localhost:8080/api").replace(/\/$/,"");
const card:CSSProperties={border:"1px solid #dfe6e1",borderRadius:14,padding:14,background:"#fff"};
const button:CSSProperties={border:0,borderRadius:9,padding:"10px 14px",background:"#176b45",color:"#fff",fontWeight:700,cursor:"pointer"};
const field:CSSProperties={width:"100%",boxSizing:"border-box",border:"1px solid #cbd5ce",borderRadius:8,padding:10,marginTop:5};
const label:CSSProperties={display:"block",fontSize:13,fontWeight:650,marginTop:10};
const money=(minor:string,currency:string)=>new Intl.NumberFormat("en-IN",{style:"currency",currency,maximumFractionDigits:2}).format(Number(minor)/100);

export function MarketplaceApp(){
 const [stores,setStores]=useState<Store[]>([]),[selected,setSelected]=useState<Store|null>(null),[products,setProducts]=useState<Product[]>([]);
 const [search,setSearch]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [token,setToken]=useState(()=>sessionStorage.getItem("marketplace-token")||"");
 const [profile,setProfile]=useState<Profile>({displayName:"",email:null,phone:null});
 const [identifier,setIdentifier]=useState(""),[password,setPassword]=useState(""),[mfaCode,setMfaCode]=useState(""),[challenge,setChallenge]=useState("");
 const [cart,setCart]=useState<CartEntry[]>(()=>{try{return JSON.parse(localStorage.getItem("marketplace-cart")||"[]");}catch{return [];}});
 const [orders,setOrders]=useState<Order[]>([]),[orderDetail,setOrderDetail]=useState<any>(null),[cancelReason,setCancelReason]=useState(""),[cancelBusy,setCancelBusy]=useState(false);
 const [cancelKey,setCancelKey]=useState(()=>sessionStorage.getItem("marketplace-cancel-key")||"");
 const [checkoutKey,setCheckoutKey]=useState(()=>sessionStorage.getItem("marketplace-checkout-key")||"");
 const [paymentKey,setPaymentKey]=useState(()=>sessionStorage.getItem("marketplace-payment-key")||"");
 const [paymentMethod,setPaymentMethod]=useState<"cash_on_delivery"|"online">("cash_on_delivery");
 const [fulfilment,setFulfilment]=useState<"delivery"|"pickup">("delivery");
 const [address,setAddress]=useState({recipientName:"",phone:"",line1:"",line2:"",locality:"",city:"",district:"",stateCode:"KA",postalCode:"",countryCode:"IN"});
 const cartCount=cart.reduce((n,x)=>n+x.lines.reduce((a,l)=>a+l.quantity,0),0);
 const visibleStores=useMemo(()=>stores.filter(s=>(s.displayName+" "+(s.city??"")+" "+(s.tagline??"")).toLowerCase().includes(search.toLowerCase())),[stores,search]);
 async function request(path:string,options:RequestInit={},auth=token){
  const headers:Record<string,string>={"Content-Type":"application/json"};if(auth)headers.Authorization="Bearer "+auth;Object.assign(headers,(options.headers||{}) as Record<string,string>);
  const response=await fetch(api+path,{...options,headers});const body=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(body.error||body.message||"Request failed ("+response.status+")");return body.data;
 }
 useEffect(()=>{localStorage.setItem("marketplace-cart",JSON.stringify(cart));},[cart]);
 useEffect(()=>{let active=true;(async()=>{try{const r=await fetch(api+"/public/marketplace/stores?limit=50");const b=await r.json();if(!r.ok)throw new Error(b.error||"Marketplace stores could not be loaded");if(active)setStores(b.data?.items??[]);}catch(e){if(active)setError(String(e));}finally{if(active)setLoading(false);}})();return()=>{active=false};},[]);
 useEffect(()=>{if(!selected){setProducts([]);return;}let active=true;(async()=>{try{const path="/public/storefront/"+encodeURIComponent(selected.tenantSlug)+"/"+encodeURIComponent(selected.slug)+"/"+encodeURIComponent(selected.storeCode)+"/products";const r=await fetch(api+path);const b=await r.json();if(!r.ok)throw new Error(b.error||"Products could not be loaded");if(active)setProducts(b.data??[]);}catch(e){if(active)setError(String(e));}})();return()=>{active=false};},[selected]);
 async function loadOrders(auth=token){if(!auth)return;try{const rows=await request("/marketplace/orders",{},auth);setOrders(rows??[]);}catch(e){setNotice("Order history unavailable: "+String(e));}}
 useEffect(()=>{if(token){void loadOrders(token);void request("/auth/me",{},token).then((u:any)=>setProfile({displayName:u.displayName??"Customer",email:u.email??null,phone:u.phone??null})).catch(()=>{sessionStorage.removeItem("marketplace-token");setToken("");setError("Your session expired. Please sign in again.");});}},[token]);
 async function signIn(){
  setBusy(true);setError("");setNotice("");
  try{if(challenge){const result=await request("/auth/mfa/verify-login",{method:"POST",body:JSON.stringify({challengeToken:challenge,code:mfaCode})},"");sessionStorage.setItem("marketplace-token",result.accessToken);setToken(result.accessToken);setProfile({displayName:result.user?.displayName??"Customer",email:result.user?.email??null,phone:result.user?.phone??null});setChallenge("");setMfaCode("");setNotice("Signed in. You can now shop across marketplace stores.");}
   else{const result=await request("/auth/login",{method:"POST",body:JSON.stringify({identifier,password})},"");if(result.mfaRequired){setChallenge(result.challengeToken);setNotice("Enter your authenticator code to finish signing in.");}else{sessionStorage.setItem("marketplace-token",result.accessToken);setToken(result.accessToken);setProfile({displayName:result.user?.displayName??"Customer",email:result.user?.email??null,phone:result.user?.phone??null});setPassword("");setNotice("Signed in. You can now shop across marketplace stores.");}}
  }catch(e){setError(String(e));}finally{setBusy(false);}
 }
 function signOut(){sessionStorage.removeItem("marketplace-token");sessionStorage.removeItem("marketplace-checkout-key");sessionStorage.removeItem("marketplace-payment-key");setCheckoutKey("");setPaymentKey("");setToken("");setOrders([]);setCart([]);setProfile({displayName:"",email:null,phone:null});setNotice("Signed out. The marketplace cart was cleared for account safety.");}
 async function addProduct(product:Product){
  if(!token){setNotice("Sign in to add products to a multi-store cart.");return;}
  if(product.availability!=="in_stock"||!product.price){setNotice("This product is currently unavailable.");return;}
  setBusy(true);setError("");
  try{
   const key=selected!.tenantSlug+":"+selected!.storeId;let entry=cart.find(x=>x.store.tenantSlug+":"+x.store.storeId===key);
   if(!entry){const created=await request("/marketplace/carts",{method:"POST",body:JSON.stringify({tenantSlug:selected!.tenantSlug,storeId:selected!.storeId,profile})});entry={store:selected!,cartId:created.cartId,lines:[]};}
   const old=entry.lines.find(x=>x.product.variantId===product.variantId),quantity=(old?.quantity??0)+1;
   const line=await request("/marketplace/carts/"+entry.cartId+"/lines",{method:"POST",body:JSON.stringify({tenantSlug:selected!.tenantSlug,variantId:product.variantId,quantity:String(quantity)})});
   const nextLine={lineId:line.id,product,quantity};const lines=old?entry.lines.map(x=>x.product.variantId===product.variantId?nextLine:x):[...entry.lines,nextLine];
   const nextEntry={...entry,lines};setCart(oldCart=>{const found=oldCart.some(x=>x.store.tenantSlug+":"+x.store.storeId===key);return found?oldCart.map(x=>x.store.tenantSlug+":"+x.store.storeId===key?nextEntry:x):[...oldCart,nextEntry];});
   setCheckoutKey("");setPaymentKey("");sessionStorage.removeItem("marketplace-checkout-key");sessionStorage.removeItem("marketplace-payment-key");setNotice(product.name+" added to your marketplace cart.");
  }catch(e){setError(String(e));}finally{setBusy(false);}
 }
 async function removeLine(entry:CartEntry,line:CartLine){
  try{await request("/marketplace/carts/"+entry.cartId+"/lines/"+line.lineId+"/remove",{method:"POST",body:JSON.stringify({tenantSlug:entry.store.tenantSlug})});
   setCart(old=>old.map(x=>x.cartId!==entry.cartId?x:{...x,lines:x.lines.filter(y=>y.lineId!==line.lineId)}).filter(x=>x.lines.length));setCheckoutKey("");setPaymentKey("");sessionStorage.removeItem("marketplace-checkout-key");sessionStorage.removeItem("marketplace-payment-key");}
  catch(e){setError(String(e));}
 }
 async function viewOrder(id:string){try{const detail=await request("/marketplace/orders/"+id);setOrderDetail(detail);}catch(e){setError(String(e));}}
 async function requestCancellation(){if(!orderDetail)return;if(cancelReason.trim().length<5){setError("Enter a cancellation reason with at least five characters.");return;}setCancelBusy(true);setError("");try{const key=cancelKey||crypto.randomUUID().replace(/-/g,"");if(!cancelKey){setCancelKey(key);sessionStorage.setItem("marketplace-cancel-key",key);}const result=await request("/marketplace/orders/"+orderDetail.id+"/cancellations",{method:"POST",body:JSON.stringify({idempotencyKey:key,reason:cancelReason.trim()})});setNotice(result.allRequested?"Cancellation/refund requests were sent to every store.":"Some store requests need operator follow-up. Retry with the same request key to resume.");if(result.allRequested){setCancelKey("");sessionStorage.removeItem("marketplace-cancel-key");}await viewOrder(orderDetail.id);void loadOrders();}catch(e){setError(String(e));}finally{setCancelBusy(false);}}
 async function checkout(){
  if(!token){setError("Sign in before checkout.");return;}if(cart.length<2){setError("Add products from at least two different stores to create a multi-store order.");return;}
  if(cart.length>10){setError("A marketplace order supports up to ten stores.");return;}
  if(!profile.displayName.trim()||profile.displayName.trim().length<2){setError("Enter your customer name.");return;}
  if(fulfilment==="delivery"&&(!address.recipientName||!address.phone||!address.line1||!address.city||!address.postalCode)){setError("Complete the delivery address.");return;}
  if(paymentMethod==="cash_on_delivery"&&fulfilment==="pickup"){setError("Cash on delivery is available only for delivery. Choose online payment for pickup.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const orderKey=checkoutKey||crypto.randomUUID().replace(/-/g,"");if(!checkoutKey){setCheckoutKey(orderKey);sessionStorage.setItem("marketplace-checkout-key",orderKey);}
   const created=await request("/marketplace/orders",{method:"POST",body:JSON.stringify({idempotencyKey:orderKey,paymentMethod,providerCode:paymentMethod==="online"?"razorpay":null,fulfilmentMethod:fulfilment,settlementCurrencyCode:"INR",carts:cart.map(x=>({tenantSlug:x.store.tenantSlug,cartId:x.cartId})),address:fulfilment==="delivery"?address:undefined,profile})});
   const parent=created.parentOrder??created;
   if(paymentMethod==="online"){
    const payKey=paymentKey||crypto.randomUUID().replace(/-/g,"");if(!paymentKey){setPaymentKey(payKey);sessionStorage.setItem("marketplace-payment-key",payKey);}
    const payment=await request("/marketplace/orders/"+parent.id+"/razorpay/order",{method:"POST",body:JSON.stringify({idempotencyKey:payKey})});
    const launch=()=>{const Razorpay=(window as any).Razorpay;if(!Razorpay){setError("Razorpay Checkout did not load. The pending marketplace order is saved; contact support to resume payment.");return;}
     const checkout=new Razorpay({key:payment.keyId,amount:payment.amountMinor,currency:payment.currencyCode,order_id:payment.providerOrderId,name:"Marketplace checkout",description:parent.order_number??"Multi-store order",handler:()=>{setNotice("Payment submitted. Store orders will be confirmed after the signed provider capture callback.");setCart([]);setCheckoutKey("");setPaymentKey("");sessionStorage.removeItem("marketplace-checkout-key");sessionStorage.removeItem("marketplace-payment-key");void loadOrders();}});
     checkout.on("payment.failed",(response:any)=>setError("Payment failed: "+String(response?.error?.description??"Please retry or contact support.")));checkout.open();};
    if((window as any).Razorpay)launch();else{const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";script.onload=launch;script.onerror=()=>setError("Unable to load Razorpay Checkout.");document.body.appendChild(script);}
   }else{setCart([]);setCheckoutKey("");setPaymentKey("");sessionStorage.removeItem("marketplace-checkout-key");sessionStorage.removeItem("marketplace-payment-key");setNotice("Marketplace order "+parent.order_number+" placed. Each store will fulfil its own child order.");void loadOrders();}
  }catch(e){setError(String(e));}finally{setBusy(false);}
 }
 const input=(name:keyof typeof address)=>({value:address[name],onChange:(e:ChangeEvent<HTMLInputElement>)=>setAddress(old=>({...old,[name]:e.target.value}))});
 return <main style={{maxWidth:1180,margin:"0 auto",padding:20,color:"#18251d",fontFamily:"system-ui, sans-serif"}}>
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",marginBottom:18}}>
   <div><div style={{fontSize:12,fontWeight:800,color:"#176b45",letterSpacing:1}}>SUPERMARKET</div><h1 style={{margin:"3px 0",fontSize:30}}>Marketplace</h1><div style={{color:"#64746a"}}>Shop across local stores in one multi-store order</div></div>
   <div style={{display:"flex",alignItems:"center",gap:10}}><strong>{cartCount} items · {cart.length} stores</strong><button style={button} onClick={()=>setSelected(null)}>Browse stores</button></div>
  </header>
  {(error||notice)&&<div role="status" style={{padding:12,borderRadius:9,background:error?"#fff1f0":"#eef8f1",color:error?"#9d2525":"#176b45",marginBottom:14}}>{error||notice}</div>}
  <section style={{display:"grid",gridTemplateColumns:"minmax(0,2fr) minmax(290px,1fr)",gap:16,alignItems:"start"}}>
   <div>
    {selected?<><button style={{...button,background:"#52645a",marginBottom:12}} onClick={()=>setSelected(null)}>← All stores</button><div style={{...card,marginBottom:12}}><h2 style={{margin:"0 0 4px"}}>{selected.displayName}</h2><div style={{color:"#64746a"}}>{selected.city??"Local store"} · {selected.isOpenNow?"Open now":"Hours vary"} · {selected.acceptingOrders?"Accepting orders":"Not accepting orders"}</div>{selected.tagline&&<p>{selected.tagline}</p>}</div>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12}}>{products.map(p=><article key={p.variantId} style={card}><strong>{p.name}</strong><div style={{fontSize:13,color:"#64746a",marginTop:4}}>{p.variantName??p.sku} · {p.unitSymbol}</div>{p.description&&<p style={{fontSize:13}}>{p.description}</p>}<div style={{fontWeight:800,margin:"10px 0"}}>{p.price?money(p.price.totalMinor,p.price.currencyCode):"Price unavailable"}</div><button style={button} disabled={busy||p.availability!=="in_stock"||!p.price||!selected.acceptingOrders} onClick={()=>void addProduct(p)}>{p.availability==="in_stock"?"Add to cart":"Out of stock"}</button></article>)}</div>
    </>:<><input style={{...field,margin:"0 0 14px"}} placeholder="Search stores, city or tagline" value={search} onChange={e=>setSearch(e.target.value)}/>{loading?<p>Loading marketplace stores…</p>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:12}}>{visibleStores.map(s=><article key={s.tenantSlug+":"+s.storeId} style={card}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong>{s.displayName}</strong>{s.featured&&<span style={{fontSize:11,color:"#176b45",fontWeight:800}}>FEATURED</span>}</div><p style={{color:"#64746a",margin:"6px 0"}}>{s.city??"Local store"} · {s.currencyCode}</p><div style={{fontSize:13,marginBottom:10}}>{s.tagline??"Shop local products"}<br/>{s.isOpenNow?"Open now":"Check store hours"} · {s.acceptingOrders?"Accepting orders":"Orders paused"}</div><button style={button} disabled={!s.acceptingOrders} onClick={()=>{setSelected(s);setError("");}}>Browse products</button></article>)}</div>}{!loading&&!visibleStores.length&&<p>No stores match your search.</p>}</>}
   </div>
   <aside style={{display:"grid",gap:12}}>
    <section style={card}><h3 style={{marginTop:0}}>Account</h3>{token?<><div style={{fontSize:13,color:"#64746a"}}>Signed in</div><label style={label}>Customer name<input style={field} value={profile.displayName} onChange={e=>setProfile(p=>({...p,displayName:e.target.value}))}/></label><label style={label}>Email<input style={field} value={profile.email??""} onChange={e=>setProfile(p=>({...p,email:e.target.value||null}))}/></label><label style={label}>Phone<input style={field} value={profile.phone??""} onChange={e=>setProfile(p=>({...p,phone:e.target.value||null}))}/></label><button style={{...button,background:"#52645a",marginTop:10}} onClick={signOut}>Sign out</button></>:<><label style={label}>Email or phone<input style={field} value={identifier} onChange={e=>setIdentifier(e.target.value)} /></label>{challenge?<label style={label}>Authenticator code<input style={field} value={mfaCode} onChange={e=>setMfaCode(e.target.value)}/></label>:<label style={label}>Password<input style={field} type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}<button style={{...button,marginTop:12}} disabled={busy} onClick={()=>void signIn()}>{challenge?"Verify and sign in":"Sign in"}</button></>}</section>
    <section style={card}><h3 style={{marginTop:0}}>Multi-store cart</h3>{!cart.length?<p style={{color:"#64746a"}}>Add products from two or more stores to checkout together.</p>:cart.map(entry=><div key={entry.cartId} style={{borderBottom:"1px solid #edf0ed",paddingBottom:9,marginBottom:9}}><strong>{entry.store.displayName}</strong>{entry.lines.map(line=><div key={line.lineId} style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:13,marginTop:6}}><span>{line.product.name} × {line.quantity}</span><button onClick={()=>void removeLine(entry,line)} style={{border:0,background:"transparent",color:"#9d2525",cursor:"pointer"}}>Remove</button></div>)}</div>)}
     {cart.length>0&&<><label style={label}>Fulfilment<select style={field} value={fulfilment} onChange={e=>{const next=e.target.value as "delivery"|"pickup";setFulfilment(next);if(next==="pickup")setPaymentMethod("online");}}><option value="delivery">Delivery</option><option value="pickup">Pickup</option></select></label>{fulfilment==="delivery"&&<><label style={label}>Recipient<input style={field} {...input("recipientName")}/></label><label style={label}>Phone<input style={field} {...input("phone")}/></label><label style={label}>Address<input style={field} {...input("line1")}/></label><label style={label}>Area / locality<input style={field} {...input("locality")}/></label><label style={label}>City<input style={field} {...input("city")}/></label><label style={label}>State code<input style={field} {...input("stateCode")}/></label><label style={label}>Postal code<input style={field} {...input("postalCode")}/></label></>}
      <label style={label}>Payment<select style={field} value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as any)}><option value="cash_on_delivery" disabled={fulfilment==="pickup"}>Cash on delivery</option><option value="online">Online · Razorpay Route</option></select></label>
      <button style={{...button,width:"100%",marginTop:12}} disabled={busy||cart.length<2} onClick={()=>void checkout()}>{busy?"Processing…":"Place multi-store order"}</button>
     </>}
    </section>
    <section style={card}><h3 style={{marginTop:0}}>Your marketplace orders</h3>{orders.length?orders.slice(0,5).map(o=><div key={o.id} style={{padding:"7px 0",borderBottom:"1px solid #edf0ed"}}><div style={{display:"flex",justifyContent:"space-between",gap:8}}><strong>{o.orderNumber}</strong><button onClick={()=>void viewOrder(o.id)} style={{border:0,background:"transparent",color:"#176b45",fontWeight:700,cursor:"pointer"}}>Details</button></div><div style={{fontSize:13,color:"#64746a"}}>{o.status} · {o.paymentStatus??"payment pending"}</div></div>):<p style={{color:"#64746a"}}>No marketplace orders yet.</p>}</section>
    {orderDetail&&<section style={{...card,marginTop:12}}><div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><h3 style={{marginTop:0}}>Order {orderDetail.orderNumber}</h3><button onClick={()=>setOrderDetail(null)} style={{border:0,background:"transparent",cursor:"pointer"}}>Close</button></div><div style={{fontSize:13,color:"#64746a"}}>Payment: {orderDetail.paymentStatus??orderDetail.status} · Fulfilment: {orderDetail.fulfilmentStatus??"preparing"} · Delivery: {orderDetail.deliveryStatus??"not configured"}</div>{(orderDetail.children??[]).map((child:any)=><div key={child.id} style={{borderTop:"1px solid #edf0ed",padding:"9px 0"}}><strong>{child.storeName??child.store_name??child.tenantSlug??"Store"}</strong><div style={{fontSize:13,color:"#64746a"}}>Order {child.orderNumber??child.order_number??child.orderId??""} · {child.order?.status??child.status??"processing"}</div>{child.delivery&&<div style={{fontSize:13}}>Delivery: {child.delivery.status} {child.delivery.trackingCode?"· Tracking "+child.delivery.trackingCode:""}</div>}{(child.order?.items??child.items??[]).map((item:any,i:number)=><div key={i} style={{fontSize:13}}>{item.name??item.productName??"Item"} × {item.quantity}</div>)}</div>)}<div style={{marginTop:8}}><label style={label}>Cancellation / refund reason<textarea style={{...field,minHeight:65}} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="Tell us why you need to cancel or return this order"/></label><button style={{...button,background:"#9a4a2e",marginTop:10}} disabled={cancelBusy} onClick={()=>void requestCancellation()}>{cancelBusy?"Submitting…":"Request cancellation / refund from all stores"}</button></div>{(orderDetail.events??[]).slice(-5).map((event:any,i:number)=><div key={i} style={{fontSize:12,color:"#64746a",marginTop:6}}>{event.event_type} · {event.occurredAt?new Date(event.occurredAt).toLocaleString():""}</div>)}</section>}
   </aside>
  </section>
 </main>;
}
