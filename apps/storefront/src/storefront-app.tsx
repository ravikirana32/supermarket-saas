import {useEffect,useMemo,useState,type CSSProperties} from "react";

type Store={id:string;slug:string;storeCode:string;displayName:string;tagline:string|null;description:string|null;
 primaryColor:string;accentColor:string;currencyCode:string;locale:string;supportEmail:string|null;supportPhone:string|null;
 deliveryEnabled:boolean;pickupEnabled:boolean;minimumOrderMinor:string;seoTitle:string|null;seoDescription:string|null};
type Category={id:string;name:string;code:string};
type Product={productId:string;categoryId:string|null;variantId:string;name:string;description:string|null;sku:string;variantName:string|null;
 unitSymbol:string;availableQuantity:string;availability:"in_stock"|"out_of_stock";price:null|{currencyCode:string;totalMinor:string;sellingPriceMinor:string;taxMinor:string}};
type Address={recipientName:string;phone:string;line1:string;line2:string;locality:string;city:string;district:string;stateCode:string;postalCode:string;countryCode:string};
type Profile={displayName:string;email:string|null;phone:string|null};
type Order={id:string;orderNumber:string;status:string;paymentStatus:string;totalMinor:string;currencyCode?:string;createdAt?:string};
const api=(import.meta.env.VITE_API_BASE_URL??"http://localhost:8080/api").replace(/\/$/,"");

export function StorefrontApp(){
 const [,tenantSlug,storeSlug,storeCode]=window.location.pathname.split("/");
 const storageKey="storefront-cart:"+tenantSlug+":"+storeCode;
 const checkoutKeyStorageKey="storefront-checkout:"+tenantSlug+":"+storeCode;
 const guestTokenKey="storefront-guest-token:"+tenantSlug+":"+storeCode;
 const guestAccountCreatedKey="storefront-guest-created:"+tenantSlug+":"+storeCode;
 const guestNameKey="storefront-guest-name:"+tenantSlug+":"+storeCode;
 const guestDestinationKey="storefront-guest-destination:"+tenantSlug+":"+storeCode;
 const tokenKey="storefront-token:"+tenantSlug;
 const [store,setStore]=useState<Store|null>(null),[products,setProducts]=useState<Product[]>([]),[categories,setCategories]=useState<Category[]>([]);
 const [categoryId,setCategoryId]=useState(""),[search,setSearch]=useState("");
 const [cart,setCart]=useState<Record<string,number>>({});
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [selected,setSelected]=useState<Product|null>(null);
 const [accessToken,setAccessToken]=useState(()=>sessionStorage.getItem(tokenKey)||"");
 const [guestToken,setGuestToken]=useState(()=>sessionStorage.getItem(guestTokenKey)||""),[guestMode,setGuestMode]=useState(false),[guestChannel,setGuestChannel]=useState<"email"|"sms">("email"),[guestDestination,setGuestDestination]=useState(()=>sessionStorage.getItem(guestDestinationKey)||""),[guestDisplayName,setGuestDisplayName]=useState(()=>sessionStorage.getItem(guestNameKey)||""),[guestChallengeId,setGuestChallengeId]=useState(""),[guestCode,setGuestCode]=useState(""),[guestBusy,setGuestBusy]=useState(false),[allowTransactionalFallback,setAllowTransactionalFallback]=useState(false),[guestAccountCreated,setGuestAccountCreated]=useState(()=>sessionStorage.getItem(guestAccountCreatedKey)==="true"),[guestPassword,setGuestPassword]=useState(""),[guestPasswordSet,setGuestPasswordSet]=useState(()=>sessionStorage.getItem(guestAccountCreatedKey+":passwordSet")==="true");
 const [profile,setProfile]=useState<Profile|null>(null),[authUser,setAuthUser]=useState<any>(null);
 const [authMode,setAuthMode]=useState<"login"|"mfa">("login");
 const [authForm,setAuthForm]=useState({identifier:"",password:"",code:""});
 const [challengeToken,setChallengeToken]=useState("");
 const [authBusy,setAuthBusy]=useState(false);
 const [address,setAddress]=useState<Address>({recipientName:"",phone:"",line1:"",line2:"",locality:"",city:"",district:"",stateCode:"KA",postalCode:"",countryCode:"IN"});
 const [deliverySlots,setDeliverySlots]=useState<any[]>([]),[deliverySlotId,setDeliverySlotId]=useState("");
 const [deliveryQuote,setDeliveryQuote]=useState<any>(null),[promotionCode,setPromotionCode]=useState("");
 const [customerNote,setCustomerNote]=useState(""),[checkoutBusy,setCheckoutBusy]=useState(false),[paymentMethod,setPaymentMethod]=useState<"cash_on_delivery"|"online">("cash_on_delivery"),[paymentConfig,setPaymentConfig]=useState({enabled:false,providerCode:null as string|null}),[checkoutIdempotencyKey,setCheckoutIdempotencyKey]=useState(()=>sessionStorage.getItem(checkoutKeyStorageKey)||"");
 const [paymentReturn,setPaymentReturn]=useState<{paymentId:string;orderId:string}|null>(null),[paymentStatus,setPaymentStatus]=useState<any>(null),[loyaltySummary,setLoyaltySummary]=useState<any>(null),[referralSummary,setReferralSummary]=useState<any>(null),[referralCodeInput,setReferralCodeInput]=useState(""),[redemptionPointsInput,setRedemptionPointsInput]=useState(""),[redemptionQuote,setRedemptionQuote]=useState<any>(null),[orderDisputes,setOrderDisputes]=useState<any[]>([]),[selectedDisputeOrder,setSelectedDisputeOrder]=useState<string>(""),[orders,setOrders]=useState<Order[]>([]),[savedAddresses,setSavedAddresses]=useState<any[]>([]),[selectedAddressId,setSelectedAddressId]=useState(""),[preferences,setPreferences]=useState({orderUpdates:true,promotions:false,preferredLocale:"en-IN" as string|null}),[preferencesBusy,setPreferencesBusy]=useState(false),[orderConfirmation,setOrderConfirmation]=useState<any>(null),[selectedOrderDetail,setSelectedOrderDetail]=useState<any>(null),[orderDetailBusy,setOrderDetailBusy]=useState(false),[deliveryDisputeCategory,setDeliveryDisputeCategory]=useState("not_received"),[deliveryDisputeDescription,setDeliveryDisputeDescription]=useState(""),[deliveryDisputeKey,setDeliveryDisputeKey]=useState(()=>crypto.randomUUID()),[exchangeOrderId,setExchangeOrderId]=useState(""),[exchangeQuote,setExchangeQuote]=useState<any>(null),[exchangeQuoteBusy,setExchangeQuoteBusy]=useState(false);
 const cartCount=Object.values(cart).reduce((a,b)=>a+b,0);
 const money=(minor:string,currency=store?.currencyCode||"INR")=>new Intl.NumberFormat(store?.locale||"en-IN",{style:"currency",currency,maximumFractionDigits:2}).format(Number(minor)/100);
 const filtered=useMemo(()=>products.filter(p=>String(p.name+" "+p.sku).toLowerCase().includes(search.toLowerCase())&&(!categoryId||p.categoryId===categoryId)),[products,search,categoryId]);
 const localTotal=products.reduce((sum,p)=>sum+(Number(p.price?.totalMinor||0)*(cart[p.variantId]||0)),0);
 async function guestApiRequest(path:string,options:RequestInit={},token=guestToken){
  const headers:Record<string,string>={"Content-Type":"application/json","x-guest-checkout-token":token};
  Object.assign(headers,(options.headers||{}) as Record<string,string>);
  const response=await fetch(api+path,{...options,headers});
  const body=await response.json().catch(()=>({}));
  if(!response.ok){const message=typeof body.error==="string"?body.error:body.error?.message||body.message||"Guest checkout request failed ("+response.status+")";throw new Error(message);}
  return body.data;
 }
 function guestPath(suffix:string){return "/public/storefront/"+tenantSlug+"/"+storeSlug+"/"+storeCode+"/guest/"+suffix;}
 async function requestGuestCode(){
  setGuestBusy(true);setError("");setNotice("");
  try{const result=await fetch(api+guestPath("challenges"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({channel:guestChannel,destination:guestDestination,displayName:guestDisplayName})});
   const body=await result.json().catch(()=>({}));if(!result.ok)throw new Error(body.error||"Could not send verification code.");
   setGuestChallengeId(body.data.challengeId);setNotice("A one-time code was sent to your verified contact channel. It expires in 10 minutes.");
  }catch(e){setError(String(e));}finally{setGuestBusy(false);}
 }
 async function verifyGuestCode(){
  if(!guestChallengeId)return;
  setGuestBusy(true);setError("");
  try{const result=await fetch(api+guestPath("challenges/verify"),{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({challengeId:guestChallengeId,code:guestCode,allowTransactionalFallback})});
   const body=await result.json().catch(()=>({}));if(!result.ok)throw new Error(body.error||"Guest verification failed.");
   sessionStorage.setItem(guestTokenKey,body.data.guestToken);sessionStorage.setItem(guestAccountCreatedKey,String(Boolean(body.data.createdAccount)));sessionStorage.setItem(guestNameKey,body.data.customer.displayName||guestDisplayName);sessionStorage.setItem(guestDestinationKey,guestDestination);setGuestAccountCreated(Boolean(body.data.createdAccount));setGuestToken(body.data.guestToken);
   setGuestDisplayName(body.data.customer.displayName||guestDisplayName);setGuestChallengeId("");setGuestCode("");
   setNotice(body.data.createdAccount?"Guest profile created. Your verified contact is linked to this customer identity. Set a password below to sign in later.":"Your verified contact is linked to your existing customer identity.");
  }catch(e){setError(String(e));}finally{setGuestBusy(false);}
 }
 async function claimGuestAccount(){
  if(!guestToken||!guestPassword)return;
  setGuestBusy(true);setError("");
  try{await guestApiRequest(guestPath("claim-account"),{method:"POST",body:JSON.stringify({password:guestPassword})});
   sessionStorage.setItem(guestAccountCreatedKey+":passwordSet","true");setGuestPasswordSet(true);setGuestPassword("");
   setNotice("Password created. Your guest orders are now linked to a sign-in-ready customer account.");
  }catch(e){setError("Password could not be set: "+String(e));}finally{setGuestBusy(false);}
 }
 async function loadGuestOrders(token=guestToken){
  if(!token)return;
  try{const result=await guestApiRequest(guestPath("orders"),{},token);setOrders(Array.isArray(result)?result:result.orders??[]);}
  catch(e){setNotice("Guest order history is unavailable: "+String(e));}
 }
 async function apiRequest(path:string,options:RequestInit={},token=accessToken){
  const headers:Record<string,string>={"Content-Type":"application/json","x-tenant-slug":tenantSlug};
  if(token)headers.Authorization="Bearer "+token;
  Object.assign(headers,(options.headers||{}) as Record<string,string>);
  const response=await fetch(api+path,{...options,headers});
  const body=await response.json().catch(()=>({}));
  if(!response.ok){const message=typeof body.error==="string"?body.error:body.error?.message||body.message||"Request failed ("+response.status+")";throw new Error(message);}
  return body.data;
 }
 async function loadProfile(token:string){
  try{
   const p=await apiRequest("/commerce/customer/profile",{},token);
   if(p){setProfile({displayName:p.displayName||authUser?.displayName||"Customer",email:p.email??authUser?.email??null,phone:p.phone??authUser?.phone??null});}
  }catch(e){setNotice("Customer profile could not be loaded: "+String(e));}
 }
 async function loadPaymentConfig(token=accessToken){
  if(!token)return;
  try{const config=await apiRequest("/commerce/payment/session-config",{},token);setPaymentConfig({enabled:Boolean(config.enabled),providerCode:config.providerCode||null});if(!config.enabled)setPaymentMethod("cash_on_delivery");}
  catch(e){setPaymentConfig({enabled:false,providerCode:null});setNotice("Online payment is unavailable; cash on delivery remains available.");}
 }
 async function loadGuestPaymentConfig(){
  if(!store||!guestToken)return;
  try{const config=await guestApiRequest(guestPath("payment/session-config"));setPaymentConfig({enabled:Boolean(config.enabled),providerCode:config.providerCode||null});if(!config.enabled)setPaymentMethod("cash_on_delivery");}
  catch{setPaymentConfig({enabled:false,providerCode:null});setPaymentMethod("cash_on_delivery");}
 }
 async function loadPreferences(token=accessToken){
  if(!token)return;
  try{const value=await apiRequest("/commerce/customer/preferences",{},token);setPreferences({orderUpdates:value.orderUpdates!==false,promotions:Boolean(value.promotions),preferredLocale:value.preferredLocale||store?.locale||"en-IN"});}
  catch(e){setNotice("Notification preferences could not be loaded: "+String(e));}
 }
 async function savePreferences(){
  if(!accessToken||preferencesBusy)return;
  setPreferencesBusy(true);
  try{const value=await apiRequest("/commerce/customer/preferences",{method:"PUT",body:JSON.stringify(preferences)});setPreferences({...value,preferredLocale:value.preferredLocale||null});setNotice("Notification preferences saved. Promotional email consent changes are recorded.");}
  catch(e){setError("Notification preferences could not be saved: "+String(e));}
  finally{setPreferencesBusy(false);}
 }
 async function loadAddresses(token=accessToken){
  if(!token)return;
  try{const rows=await apiRequest("/commerce/customer/addresses",{},token);const list=Array.isArray(rows)?rows:[];setSavedAddresses(list);const preferred=list.find((x:any)=>x.isDefault)||list[0];if(preferred&&!selectedAddressId){setSelectedAddressId(preferred.id);setAddress({recipientName:preferred.recipientName,phone:preferred.phone,line1:preferred.line1,line2:preferred.line2||"",locality:preferred.locality||"",city:preferred.city,district:preferred.district||"",stateCode:preferred.stateCode,postalCode:preferred.postalCode,countryCode:preferred.countryCode||"IN"});}}catch(e){setNotice("Saved addresses are unavailable: "+String(e));}
 }
 async function setSelectedAddressDefault(){
  if(!accessToken||!selectedAddressId)return;
  try{await apiRequest("/commerce/customer/addresses/"+selectedAddressId+"/default",{method:"POST",body:"{}"});await loadAddresses();setNotice("Default delivery address updated.");}
  catch(e){setError("Default address could not be updated: "+String(e));}
 }
 async function deleteSelectedAddress(){
  if(!accessToken||!selectedAddressId)return;
  if(!window.confirm("Delete this saved delivery address?"))return;
  try{await apiRequest("/commerce/customer/addresses/"+selectedAddressId,{method:"DELETE",body:"{}"});setSelectedAddressId("");await loadAddresses();setNotice("Saved delivery address deleted.");}
  catch(e){setError("Address could not be deleted: "+String(e));}
 }
 async function saveCurrentAddress(){
  if(!accessToken)return;
  try{const result=await apiRequest("/commerce/customer/addresses"+(selectedAddressId?"/"+selectedAddressId:""),{method:selectedAddressId?"PUT":"POST",body:JSON.stringify({...address,label:"Home",isDefault:savedAddresses.length===0})});await loadAddresses();setSelectedAddressId(result.id);setAddress({...address});setNotice("Delivery address saved to your customer account.");}
  catch(e){setError("Address could not be saved: "+String(e));}
 }
 async function loadLoyalty(token=accessToken){
  try{
   const summary=token?await apiRequest("/commerce/customer/loyalty?"+new URLSearchParams({storeId:store!.id}).toString(),{},token)
    :guestToken?await guestApiRequest(guestPath("loyalty"),{},guestToken):null;
   setLoyaltySummary(summary);
  }catch(e){setLoyaltySummary(null);setNotice("Loyalty balance is unavailable: "+String(e));}
 }
 async function quoteLoyaltyRedemption(){
  const points=redemptionPointsInput.trim();if(!points)return;
  try{
   const quote=accessToken?await apiRequest("/commerce/customer/loyalty/redemption-quote?"+new URLSearchParams({storeId:store!.id,points}).toString(),{},accessToken)
    :await guestApiRequest(guestPath("loyalty/redemption-quote")+"?"+new URLSearchParams({points}).toString(),{},guestToken);
   setRedemptionQuote(quote);setNotice("Loyalty points discount is quoted. Checkout will revalidate the balance and cart.");
  }catch(e){setRedemptionQuote(null);setError("Points cannot be applied: "+String(e));}
 }
 async function loadReferralSummary(token=accessToken){
  try{
   const summary=token?await apiRequest("/commerce/customer/loyalty/referral?"+new URLSearchParams({storeId:store!.id}).toString(),{},token)
    :guestToken?await guestApiRequest(guestPath("loyalty/referral"),{},guestToken):null;
   setReferralSummary(summary);
  }catch{setReferralSummary(null);}
 }
 async function applyReferralCode(){
  const code=referralCodeInput.trim();if(!code)return;
  try{
   const payload={code,storeId:store!.id};
   if(accessToken)await apiRequest("/commerce/customer/loyalty/referral/apply",{method:"POST",body:JSON.stringify(payload)},accessToken);
   else await guestApiRequest(guestPath("loyalty/referral"),{method:"POST",body:JSON.stringify({code})},guestToken);
   setReferralCodeInput("");setNotice("Referral code applied. Rewards are granted only after your first eligible paid and completed order.");
   await loadReferralSummary();
  }catch(e){setError("Referral code could not be applied: "+String(e));}
 }
 async function loadOrderDetails(orderId:string){if(!accessToken)return;setOrderDetailBusy(true);try{const [result,evidence,returnRequests]=await Promise.all([apiRequest("/commerce/orders/"+encodeURIComponent(orderId),{},accessToken),apiRequest("/commerce/orders/"+encodeURIComponent(orderId)+"/delivery/evidence",{},accessToken),apiRequest("/commerce/orders/"+encodeURIComponent(orderId)+"/cancellation-requests",{},accessToken).catch(()=>[])]);setSelectedOrderDetail({...result,deliveryEvidence:evidence,returnRequests});}catch(e){setNotice("Order tax summary is unavailable: "+String(e));}finally{setOrderDetailBusy(false);}}
 async function submitDeliveryDispute(orderId:string){if(!accessToken)return;try{await apiRequest("/commerce/orders/"+encodeURIComponent(orderId)+"/delivery/disputes",{method:"POST",body:JSON.stringify({category:deliveryDisputeCategory,description:deliveryDisputeDescription,idempotencyKey:deliveryDisputeKey})},accessToken);setDeliveryDisputeDescription("");setDeliveryDisputeKey(crypto.randomUUID());setNotice("Delivery issue submitted to the store. You can follow its status below.");await loadOrderDetails(orderId);}catch(e){setNotice("Delivery issue could not be submitted: "+String(e));}}
 async function loadOrders(token=accessToken){
  if(!token)return;
  try{const result=await apiRequest("/commerce/orders",{},token);setOrders(Array.isArray(result)?result:result.orders??[]);}
  catch(e){setNotice("Order history is unavailable: "+String(e));}
 }
 async function loadSlots(token=accessToken){
  if(!store||(!token&&!guestToken)||!store.deliveryEnabled)return;
  const from=new Date(),to=new Date(Date.now()+7*24*60*60*1000);
  try{
   const result=token?await apiRequest("/commerce/delivery/slots?"+new URLSearchParams({storeId:store.id,from:from.toISOString(),to:to.toISOString()}).toString(),{},token)
    :await guestApiRequest(guestPath("delivery/slots")+"?"+new URLSearchParams({from:from.toISOString(),to:to.toISOString()}).toString(),{},guestToken);
   const slots=Array.isArray(result)?result:result.slots??[];
   setDeliverySlots(slots);
   if(slots.length&&!deliverySlotId)setDeliverySlotId(slots[0].id);
  }catch(e){setDeliverySlots([]);setNotice("Delivery slots could not be loaded: "+String(e));}
 }
 useEffect(()=>{
  try{const saved=JSON.parse(localStorage.getItem(storageKey)||"{}");if(saved&&typeof saved==="object")setCart(saved);}catch{}
 },[storageKey]);
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(cart));}catch{}},[cart,storageKey]);
 useEffect(()=>{
  if(!tenantSlug||!storeSlug||!storeCode){setError("Store URL must include tenant slug, storefront slug and store code.");setLoading(false);return;}
  Promise.all([
   fetch(api+"/public/storefront/"+tenantSlug+"/"+storeSlug+"/"+storeCode).then(r=>{if(!r.ok)throw new Error("Storefront is not available.");return r.json();}),
   fetch(api+"/public/storefront/"+tenantSlug+"/"+storeSlug+"/"+storeCode+"/products").then(r=>{if(!r.ok)throw new Error("Products could not be loaded.");return r.json();}),
   fetch(api+"/public/storefront/"+tenantSlug+"/"+storeSlug+"/"+storeCode+"/categories").then(r=>r.ok?r.json():{data:[]})
  ]).then(([s,p,c])=>{
   setStore(s.data);setProducts(p.data);setCategories(c.data);document.title=s.data.seoTitle||s.data.displayName;
   let meta=document.querySelector('meta[name="description"]');
   if(!meta){meta=document.createElement("meta");meta.setAttribute("name","description");document.head.appendChild(meta);}
   meta.setAttribute("content",s.data.seoDescription||s.data.tagline||s.data.displayName);
   let canonical=document.querySelector('link[rel="canonical"]') as HTMLLinkElement|null;
   if(!canonical){canonical=document.createElement("link");canonical.rel="canonical";document.head.appendChild(canonical);}
   canonical.href=window.location.href;
   const schema=document.createElement("script");schema.type="application/ld+json";schema.dataset.storefrontSchema="true";
   schema.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Store","name":s.data.displayName,"description":s.data.seoDescription||s.data.tagline||"Local store"});
   document.head.querySelector('script[data-storefront-schema]')?.remove();document.head.appendChild(schema);
  }).catch(e=>setError(String(e.message||e))).finally(()=>setLoading(false));
 },[tenantSlug,storeSlug,storeCode]);
 useEffect(()=>{if(accessToken){void loadProfile(accessToken);void loadOrders(accessToken);void loadAddresses(accessToken);void loadPreferences(accessToken);void loadPaymentConfig(accessToken);if(store){void loadLoyalty(accessToken);void loadReferralSummary(accessToken);}}},[accessToken,store]);
 useEffect(()=>{if(guestToken&&!accessToken&&store){void loadGuestPaymentConfig();void loadLoyalty("");void loadReferralSummary("");}},[guestToken,accessToken,store]);
 useEffect(()=>{const q=new URLSearchParams(window.location.search),paymentId=q.get("payment_id"),orderId=q.get("order_id");if(paymentId&&orderId&&/^[0-9a-f-]{36}$/i.test(paymentId)&&/^[0-9a-f-]{36}$/i.test(orderId))setPaymentReturn({paymentId,orderId});},[]);
 useEffect(()=>{if(!paymentReturn)return;let active=true;(async()=>{try{let status:any;if(guestToken&&!accessToken)status=await guestApiRequest(guestPath("payments/"+paymentReturn.paymentId+"/status"));else if(accessToken)status=await apiRequest("/commerce/payments/"+paymentReturn.paymentId+"/status",{},accessToken);else{setNotice("Payment return received. Resume the same guest session or sign in to verify the final status.");return;}if(!active)return;if(status.orderId!==paymentReturn.orderId)throw new Error("Payment return does not match this order.");setPaymentStatus(status);setNotice("Payment "+status.paymentStatus+" · order "+status.orderNumber+" is "+status.orderStatus+".");}catch(e){if(active)setNotice("Payment status is not yet available: "+String(e));}})();return()=>{active=false};},[paymentReturn,guestToken,accessToken]);
 useEffect(()=>{if(guestToken&&!accessToken)void loadGuestOrders(guestToken);},[guestToken,accessToken]);
 useEffect(()=>{if(store&&(accessToken||guestToken))void loadSlots(accessToken||"");},[store,accessToken,guestToken]);
 function add(p:Product){setCart(old=>({...old,[p.variantId]:Math.min(999,(old[p.variantId]||0)+1)}));setCheckoutIdempotencyKey("");sessionStorage.removeItem(checkoutKeyStorageKey);setNotice(p.name+" added to your cart.");}
 function changeQuantity(variantId:string,quantity:number){
  if(quantity<=0){setCart(old=>{const next={...old};delete next[variantId];return next;});setCheckoutIdempotencyKey("");sessionStorage.removeItem(checkoutKeyStorageKey);return;}
  setCart(old=>({...old,[variantId]:Math.min(999,quantity)}));setCheckoutIdempotencyKey("");sessionStorage.removeItem(checkoutKeyStorageKey);
 }
 async function submitLogin(){
  setAuthBusy(true);setError("");setNotice("");
  try{
   const result=await apiRequest("/auth/login",{method:"POST",body:JSON.stringify({identifier:authForm.identifier,password:authForm.password})},"");
   if(result.mfaRequired){setChallengeToken(result.challengeToken);setAuthMode("mfa");setNotice("Enter your authenticator code to complete sign-in.");}
   else await completeLogin(result);
  }catch(e){setError(String(e));}finally{setAuthBusy(false);}
 }
 async function submitMfa(){
  setAuthBusy(true);setError("");
  try{const result=await apiRequest("/auth/mfa/verify-login",{method:"POST",body:JSON.stringify({challengeToken,code:authForm.code})},"");await completeLogin(result);}
  catch(e){setError(String(e));}finally{setAuthBusy(false);}
 }
 async function completeLogin(result:any){
  if(!result.accessToken)throw new Error("Login did not return an access token.");
  sessionStorage.setItem(tokenKey,result.accessToken);sessionStorage.removeItem(guestTokenKey);sessionStorage.removeItem(guestAccountCreatedKey);sessionStorage.removeItem(guestAccountCreatedKey+":passwordSet");sessionStorage.removeItem(guestNameKey);sessionStorage.removeItem(guestDestinationKey);sessionStorage.removeItem(checkoutKeyStorageKey);setCheckoutIdempotencyKey("");setGuestToken("");setGuestAccountCreated(false);setGuestPasswordSet(false);setAccessToken(result.accessToken);setAuthUser(result.user??null);
  setAuthMode("login");setChallengeToken("");setAuthForm({identifier:"",password:"",code:""});
  setNotice("Signed in. Your saved guest cart is ready for checkout.");
 }
 async function logout(){
  if(guestToken){try{await guestApiRequest(guestPath("logout"),{method:"POST",body:"{}"});}catch{}}
  sessionStorage.removeItem(tokenKey);sessionStorage.removeItem(guestTokenKey);sessionStorage.removeItem(guestAccountCreatedKey);sessionStorage.removeItem(guestAccountCreatedKey+":passwordSet");sessionStorage.removeItem(guestNameKey);sessionStorage.removeItem(guestDestinationKey);sessionStorage.removeItem(checkoutKeyStorageKey);
  setGuestToken("");setGuestAccountCreated(false);setGuestPasswordSet(false);setGuestPassword("");setCheckoutIdempotencyKey("");setAccessToken("");setPaymentMethod("cash_on_delivery");setProfile(null);setOrders([]);setSavedAddresses([]);setSelectedAddressId("");
  setPreferences({orderUpdates:true,promotions:false,preferredLocale:"en-IN"});setAuthUser(null);setGuestMode(false);setNotice("Signed out. Your local cart is preserved on this device.");
 }
 async function retryPaymentSession(){
  if(!paymentReturn)return;
  try{
   const session=guestToken&&!accessToken
    ?await guestApiRequest(guestPath("payments/"+paymentReturn.paymentId+"/session"),{method:"POST",body:"{}"})
    :await apiRequest("/commerce/payments/"+paymentReturn.paymentId+"/session",{method:"POST",body:"{}"},accessToken);
   setNotice("Opening renewed secure payment session…");window.location.assign(session.checkoutUrl);
  }catch(e){setError("Payment session could not be renewed: "+String(e));}
 }
 async function preparePaymentRetry(){
  const key=crypto.randomUUID().replace(/-/g,"");setCheckoutIdempotencyKey(key);sessionStorage.setItem(checkoutKeyStorageKey,key);
  setPaymentMethod("online");setPaymentStatus(null);setPaymentReturn(null);
  setNotice("A new payment attempt is ready. Your guest cart is retained; review the cart and continue to secure payment.");
 }
 async function checkout(){
  if(!accessToken&&!guestToken){setNotice("Sign in or verify your email/mobile to continue as a guest.");return;}
  if(!store||!cartCount||checkoutBusy)return;
  if(!store.deliveryEnabled){setError("Online checkout is not available because delivery is not enabled for this store.");return;}
  if(!address.recipientName||!address.phone||!address.line1||!address.city||!address.stateCode||!address.postalCode){setError("Complete the delivery address before checkout.");return;}
  setCheckoutBusy(true);setError("");setNotice("");setDeliveryQuote(null);
  try{
   if(guestToken&&!accessToken){
    const key=checkoutIdempotencyKey||crypto.randomUUID().replace(/-/g,"");
    sessionStorage.setItem(checkoutKeyStorageKey,key);setCheckoutIdempotencyKey(key);
    if(paymentMethod==="online"&&(!paymentConfig.enabled||!paymentConfig.providerCode))throw new Error("Guest online payment is not configured.");
    const result=await guestApiRequest(guestPath("checkout"),{method:"POST",body:JSON.stringify({
     lines:Object.entries(cart).map(([variantId,quantity])=>({variantId,quantity:String(quantity)})),
     idempotencyKey:key,address,deliverySlotId:deliverySlotId||null,promotionCode:promotionCode.trim()||null,customerNote:customerNote||null,
     paymentMethod,providerCode:paymentMethod==="online"?paymentConfig.providerCode:null,
     loyaltyPointsToRedeem:redemptionQuote?.points??null
    })});
    if(paymentMethod==="online"){
     const payment=result.payment;if(!payment?.id)throw new Error("Guest checkout did not return a pending payment record.");
     const session=await guestApiRequest(guestPath("payments/"+payment.id+"/session"),{method:"POST",body:"{}"});
     setNotice("Redirecting to secure guest payment provider…");window.location.assign(session.checkoutUrl);return;
    }
    setOrderConfirmation(result.order??result);setCart({});setPromotionCode("");setCustomerNote("");setRedemptionQuote(null);setRedemptionPointsInput("");sessionStorage.removeItem(checkoutKeyStorageKey);setCheckoutIdempotencyKey("");
    await loadGuestOrders(guestToken);await loadLoyalty("");setNotice("Guest order placed successfully. Payment is due on delivery.");return;
   }
   const customerProfile=profile||{displayName:authUser?.displayName||"Customer",email:authUser?.email??null,phone:authUser?.phone??address.phone};
   const cartData=await apiRequest("/commerce/carts",{method:"POST",body:JSON.stringify({storeId:store.id,profile:customerProfile})});
   const cartId=cartData.cart?.id??cartData.id;
   const serverCart=await apiRequest("/commerce/carts/"+cartId,{},accessToken);
   const mergedCart={...cart};
   for(const line of serverCart.lines??[])mergedCart[line.variantId]=(mergedCart[line.variantId]||0)+Number(line.quantity);
   setCart(mergedCart);
   for(const [variantId,quantity] of Object.entries(mergedCart)){
    await apiRequest("/commerce/carts/"+cartId+"/lines",{method:"POST",body:JSON.stringify({variantId,quantity:String(quantity)})});
   }
   if(paymentMethod==="online"&&(!paymentConfig.enabled||!paymentConfig.providerCode))throw new Error("Online payment adapter is not configured.");
   const deliveryInput={cartId,address,paymentMethod,deliverySlotId:deliverySlotId||null};
   const quote=await apiRequest("/commerce/delivery/quote",{method:"POST",body:JSON.stringify(deliveryInput)});
   setDeliveryQuote(quote);
   const result=await apiRequest("/commerce/checkout",{method:"POST",body:JSON.stringify({
    cartId,idempotencyKey:(()=>{const key=checkoutIdempotencyKey||crypto.randomUUID().replace(/-/g,"");sessionStorage.setItem(checkoutKeyStorageKey,key);setCheckoutIdempotencyKey(key);return key;})(),
    paymentMethod,providerCode:paymentMethod==="online"?paymentConfig.providerCode:null,fulfilmentMethod:"delivery",address,
    deliverySlotId:deliverySlotId||null,customerNote:customerNote||null,
    promotionCode:promotionCode.trim()||null,loyaltyPointsToRedeem:redemptionQuote?.points??null,profile:customerProfile
   })});
   if(paymentMethod==="online"){
    const payment=result.payment;if(!payment?.id)throw new Error("Checkout did not return a pending payment record.");
    const session=await apiRequest("/commerce/payments/"+payment.id+"/session",{method:"POST",body:"{}"});
    setNotice("Redirecting to the secure payment provider…");window.location.assign(session.checkoutUrl);return;
   }
   setOrderConfirmation(result.order??result);setCart({});setPromotionCode("");setCustomerNote("");setRedemptionQuote(null);setRedemptionPointsInput("");sessionStorage.removeItem(checkoutKeyStorageKey);setCheckoutIdempotencyKey("");
   await loadOrders(accessToken);await loadLoyalty(accessToken);
   setNotice("Order placed successfully. Payment is due on delivery.");
  }catch(e){setError(String(e));}
  finally{setCheckoutBusy(false);}
 }
 async function loadOrderDisputes(orderId:string){
  try{const rows=guestToken&&!accessToken?await guestApiRequest(guestPath("orders/"+orderId+"/disputes")):await apiRequest("/commerce/orders/"+orderId+"/disputes");
   setOrderDisputes(rows??[]);setSelectedDisputeOrder(orderId);
  }catch(e){setError("Dispute status is unavailable: "+String(e));}
 }
 async function requestOrderExchange(orderId:string){
  try{
   const available=(guestToken&&!accessToken?await guestApiRequest(guestPath("orders/"+orderId+"/returnable-lines")):await apiRequest("/commerce/orders/"+orderId+"/returnable-lines")) as Array<{orderLineId:string;lineNumber:number;sku:string;productName:string;remainingQuantity:string}>;
   const lines=available.filter(line=>Number(line.remainingQuantity)>0);if(!lines.length)throw new Error("No returnable quantity remains for this order.");
   const lineText=lines.map(line=>line.lineNumber+". "+line.productName+" ("+line.sku+") — remaining "+line.remainingQuantity).join("\\n");
   const returnSelection=window.prompt("Choose return quantities as lineNumber=quantity, separated by commas.\\n"+lineText,lines.map(line=>line.lineNumber+"="+line.remainingQuantity).join(", "));
   if(returnSelection===null)return;
   const returnLines=returnSelection.split(",").map(x=>x.trim()).filter(Boolean).map(entry=>{const m=/^(\\d+)\\s*=\\s*(\\d+(?:\\.\\d{1,3})?)$/.exec(entry);if(!m)throw new Error("Invalid return selection: "+entry);const line=lines.find(x=>x.lineNumber===Number(m[1]));if(!line)throw new Error("Unknown return line: "+m[1]);return {orderLineId:line.orderLineId,quantity:m[2]};});
   const replacements=products.filter(p=>p.availability==="in_stock"&&p.price);if(!replacements.length)throw new Error("No priced replacement variants are available.");
   const replacementText=replacements.slice(0,40).map((p,i)=>(i+1)+". "+p.name+" / "+p.sku+" · "+money(p.price!.totalMinor,p.price!.currencyCode)).join("\\n");
   const replacementSelection=window.prompt("Choose replacement quantities as productNumber=quantity.\\n"+replacementText,"1=1");if(replacementSelection===null)return;
   const replacementLines=replacementSelection.split(",").map(x=>x.trim()).filter(Boolean).map(entry=>{const m=/^(\\d+)\\s*=\\s*(\\d+(?:\\.\\d{1,3})?)$/.exec(entry);if(!m)throw new Error("Invalid replacement selection: "+entry);const p=replacements[Number(m[1])-1];if(!p)throw new Error("Unknown replacement product: "+m[1]);return {variantId:p.variantId,quantity:m[2]};});
   const reason=window.prompt("Why are you requesting this exchange?");if(!reason||reason.trim().length<5)return;
   const payload={idempotencyKey:crypto.randomUUID(),reason:reason.trim(),returnLines,replacementLines};
   const quote=guestToken&&!accessToken?await guestApiRequest(guestPath("orders/"+orderId+"/exchange-quotes"),{method:"POST",body:JSON.stringify(payload)}):await apiRequest("/commerce/orders/"+orderId+"/exchange-quotes",{method:"POST",body:JSON.stringify(payload)});
   setExchangeOrderId(orderId);setExchangeQuote(quote);setNotice("Exchange quote created. Review the price difference before accepting.");
  }catch(e){setError(e instanceof Error?e.message:"Unable to create exchange quote");}
 }
 async function acceptExchangeQuote(){if(!exchangeQuote||!exchangeOrderId)return;setExchangeQuoteBusy(true);try{const path="orders/"+exchangeOrderId+"/exchange-quotes/"+exchangeQuote.id+"/accept";const result=guestToken&&!accessToken?await guestApiRequest(guestPath(path),{method:"POST"}):await apiRequest("/commerce/"+path,{method:"POST"});setExchangeQuote({...exchangeQuote,...result});setNotice("Exchange quote accepted. Settlement intent: "+String((result.settlement as any)?.status??"created")+". Payment/refund processing is not yet complete.");}catch(e){setError(e instanceof Error?e.message:"Unable to accept exchange quote");}finally{setExchangeQuoteBusy(false);}}
 async function cancelExchangeQuote(){if(!exchangeQuote||!exchangeOrderId)return;const note=window.prompt("Why are you cancelling this exchange quote?");if(!note||note.trim().length<5)return;setExchangeQuoteBusy(true);try{const path="orders/"+exchangeOrderId+"/exchange-quotes/"+exchangeQuote.id+"/cancel";const body={note:note.trim()};const result=guestToken&&!accessToken?await guestApiRequest(guestPath(path),{method:"POST",body:JSON.stringify(body)}):await apiRequest("/commerce/"+path,{method:"POST",body:JSON.stringify(body)});setExchangeQuote({...exchangeQuote,...result});setNotice("Exchange quote cancelled; return quantities are released.");}catch(e){setError(e instanceof Error?e.message:"Unable to cancel exchange quote");}finally{setExchangeQuoteBusy(false);}}
 async function requestOrderCancellation(orderId:string,isReturn:boolean){
  const reason=window.prompt("Why are you requesting cancellation or return?");
  if(!reason||reason.trim().length<5)return;
  try{
   let returnLines:undefined|Array<{orderLineId:string;quantity:string}>;
   if(isReturn&&(accessToken||guestToken)){
    const available=(guestToken&&!accessToken
     ?await guestApiRequest(guestPath("orders/"+orderId+"/returnable-lines"))
     :await apiRequest("/commerce/orders/"+orderId+"/returnable-lines")) as Array<{orderLineId:string;lineNumber:number;sku:string;productName:string;remainingQuantity:string}>;
    const lines=available.filter(line=>Number(line.remainingQuantity)>0);
    if(!lines.length)throw new Error("No returnable quantity remains for this order.");
    const promptText=lines.map(line=>line.lineNumber+". "+line.productName+" ("+line.sku+") — remaining "+line.remainingQuantity).join("\n");
    const defaultScope=lines.map(line=>line.lineNumber+"="+line.remainingQuantity).join(", ");
    const selection=window.prompt("Enter return quantities as lineNumber=quantity, separated by commas. Leave out lines you are not returning.\\n"+promptText,defaultScope);
    if(selection===null)return;
    const entries=selection.split(",").map(value=>value.trim()).filter(Boolean);
    if(!entries.length)throw new Error("Select at least one return line.");
    returnLines=entries.map(entry=>{
     const match=/^(\d+)\s*=\s*(\d+(?:\.\d{1,3})?)$/.exec(entry);
     if(!match)throw new Error("Invalid return selection: "+entry);
     const line=lines.find(item=>item.lineNumber===Number(match[1]));
     if(!line)throw new Error("Unknown or unavailable return line: "+match[1]);
     return {orderLineId:line.orderLineId,quantity:match[2]};
    });
   }
   const body={idempotencyKey:crypto.randomUUID().replace(/-/g,""),reason:reason.trim(),...(returnLines?{returnLines}:{})};
   if(guestToken&&!accessToken)await guestApiRequest(guestPath("orders/"+orderId+"/cancellation-requests"),{method:"POST",body:JSON.stringify(body)});
   else await apiRequest("/commerce/orders/"+orderId+"/cancellation-requests",{method:"POST",body:JSON.stringify(body)});
   setNotice(isReturn?"Return request sent with the selected line quantities. Refund remains held until inspection is complete.":"Cancellation request sent to the store for review. A refund is not confirmed until the store and payment provider complete it.");
   if(guestToken&&!accessToken)await loadGuestOrders(guestToken);else await loadOrders(accessToken);
  }catch(e){setError("Cancellation/return request failed: "+String(e));}
 }
 async function cancelOrder(orderId:string){
  try{
   if(guestToken&&!accessToken){await guestApiRequest(guestPath("orders/"+orderId+"/cancel"),{method:"POST",body:"{}"});await loadGuestOrders();setNotice("Guest order cancellation requested.");return;}
   if(!accessToken)return;
   await apiRequest("/commerce/orders/"+orderId+"/cancel",{method:"POST",body:"{}"});await loadOrders();setNotice("Order cancellation requested.");
  }catch(e){setError(String(e));}
 }
 if(loading)return <main className="center">Loading store…</main>;
 if(error&&!store)return <main className="center error">{error}</main>;
 if(!store)return <main className="center error">Storefront unavailable</main>;
 return <div className="app" style={{"--brand":store.primaryColor,"--accent":store.accentColor} as CSSProperties}>
  <header className="top"><div><strong>{store.displayName}</strong><small>{store.tagline}</small></div>
   <div className="top-actions"><a href="/marketplace" className="secondary">Marketplace</a><span className="cart-pill">Cart · {cartCount} items</span>{accessToken||guestToken?<button className="secondary" onClick={logout}>Sign out</button>:<span className="account-label">Customer checkout</span>}</div></header>
  <section className="hero"><div><span className="eyebrow">YOUR LOCAL STORE</span><h1>{store.displayName}</h1>
   <p>{store.description||"Fresh essentials, everyday groceries and more."}</p>
   <div className="fulfil">{store.pickupEnabled&&<span>Store pickup</span>}{store.deliveryEnabled&&<span>Delivery available</span>}</div></div></section>
  <main className="content"><div className="section-head"><div><h2>Shop products</h2><p>Browse items available from this store.</p></div>
   <div className="filters"><select aria-label="Filter by category" value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
   <input aria-label="Search products" placeholder="Search products or SKU" value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
   <div className="grid">{filtered.map(p=><article className="product" key={p.variantId}>
    <div className="product-art">🛒</div><div className="product-body"><span className={p.availability==="in_stock"?"stock":"stock out"}>{p.availability==="in_stock"?"Available":"Out of stock"}</span>
     <h3>{p.name}</h3><p>{p.variantName||p.sku} · {p.unitSymbol}</p>
     <div className="buy-row"><strong>{p.price?money(p.price.totalMinor,p.price.currencyCode):"Price unavailable"}</strong>
      <button disabled={p.availability!=="in_stock"||!p.price} onClick={()=>add(p)}>Add</button></div>
     <button className="link" onClick={()=>setSelected(p)}>View details</button>
    </div></article>)}</div>
   {!filtered.length&&<p className="empty">No matching products found.</p>}
  </main>
  {cartCount>0&&<aside className="cart-summary"><div><strong>{cartCount} item(s)</strong><small>Estimated total · {money(String(localTotal),store.currencyCode)}</small></div><button onClick={()=>document.getElementById("storefront-checkout")?.scrollIntoView({behavior:"smooth"})}>Checkout</button></aside>}
  {cartCount>0&&<section id="storefront-checkout" className="checkout-section">
   <div className="checkout-title"><h2>Checkout</h2><p>Cash on delivery is currently supported in this storefront checkout.</p></div>
   <div className="checkout-columns">
    <div className="checkout-card"><h3>Your cart</h3>{products.filter(p=>cart[p.variantId]).map(p=><div className="cart-line" key={p.variantId}>
      <div><strong>{p.name}</strong><small>{money(p.price?.totalMinor||"0",p.price?.currencyCode||store.currencyCode)} each</small></div>
      <div className="quantity"><button className="secondary" onClick={()=>changeQuantity(p.variantId,(cart[p.variantId]||0)-1)}>−</button><span>{cart[p.variantId]}</span><button className="secondary" onClick={()=>changeQuantity(p.variantId,(cart[p.variantId]||0)+1)}>+</button></div>
     </div>)}
     <div className="cart-total"><strong>Estimated items total</strong><strong>{money(String(localTotal),store.currencyCode)}</strong></div>
    </div>
    <div className="checkout-card">
     {!accessToken&&!guestToken?(guestMode?<><h3>Continue as guest</h3>
      <p>Verify your email or mobile number to place an order without creating a password.</p>
      <label>Verification channel<select value={guestChannel} onChange={e=>setGuestChannel(e.target.value as "email"|"sms")}><option value="email">Email</option><option value="sms">Mobile SMS</option></select></label>
      <label>Your name<input value={guestDisplayName} onChange={e=>setGuestDisplayName(e.target.value)} autoComplete="name"/></label>
      <label>{guestChannel==="email"?"Email address":"Mobile number (+country code)"}<input value={guestDestination} onChange={e=>setGuestDestination(e.target.value)} autoComplete={guestChannel==="email"?"email":"tel"}/></label>
      <button onClick={requestGuestCode} disabled={guestBusy||!guestDisplayName.trim()||!guestDestination.trim()}>{guestBusy?"Sending…":"Send verification code"}</button>
      {guestChallengeId&&<>
       <label>Six-digit verification code<input value={guestCode} onChange={e=>setGuestCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6}/></label>
       <label className="preference-row"><input type="checkbox" checked={allowTransactionalFallback} onChange={e=>setAllowTransactionalFallback(e.target.checked)}/> <span><strong>Allow alternate-channel transactional fallback</strong><small>Optional consent for a verified email/mobile contact to be used for transactional fallback</small></span></label>
       <button onClick={verifyGuestCode} disabled={guestBusy||guestCode.length!==6}>{guestBusy?"Verifying…":"Verify and continue"}</button>
      </>}
      <button className="secondary" onClick={()=>{setGuestMode(false);setGuestChallengeId("");}}>Back to sign in</button>
     </>:<>
      <h3>Customer sign in</h3>{authMode==="login"?<>
      <label>Email or phone<input value={authForm.identifier} onChange={e=>setAuthForm({...authForm,identifier:e.target.value})} autoComplete="username"/></label>
      <label>Password<input type="password" value={authForm.password} onChange={e=>setAuthForm({...authForm,password:e.target.value})} autoComplete="current-password"/></label>
      <button onClick={submitLogin} disabled={authBusy||!authForm.identifier||!authForm.password}>{authBusy?"Signing in…":"Sign in to continue"}</button>
     </>:<>
      <label>Authenticator code<input value={authForm.code} onChange={e=>setAuthForm({...authForm,code:e.target.value})} inputMode="numeric" autoComplete="one-time-code"/></label>
      <button onClick={submitMfa} disabled={authBusy||!authForm.code}>{authBusy?"Verifying…":"Verify and sign in"}</button>
     </>}
     <button className="secondary" onClick={()=>setGuestMode(true)}>Continue as guest</button>
     </>) : <><h3>Delivery details</h3><p className="signed-in">{guestToken?"Guest checkout · "+(guestDisplayName||guestDestination):"Signed in as "+(profile?.displayName||authUser?.displayName||"Customer")}</p>
      {guestToken&&guestAccountCreated&&!guestPasswordSet&&<div className="payment-note"><strong>Secure your guest customer account</strong><small>Set a password to sign in later and access these orders from any device.</small><label>New password<input type="password" value={guestPassword} onChange={e=>setGuestPassword(e.target.value)} autoComplete="new-password"/></label><button className="secondary" onClick={claimGuestAccount} disabled={guestBusy||guestPassword.length<12}>Set account password</button></div>}
      {!guestToken&&savedAddresses.length>0&&<label>Saved address<select value={selectedAddressId} onChange={e=>{const id=e.target.value;setSelectedAddressId(id);const saved=savedAddresses.find((x:any)=>x.id===id);if(saved)setAddress({recipientName:saved.recipientName,phone:saved.phone,line1:saved.line1,line2:saved.line2||"",locality:saved.locality||"",city:saved.city,district:saved.district||"",stateCode:saved.stateCode,postalCode:saved.postalCode,countryCode:saved.countryCode||"IN"});}}><option value="">Enter a new address</option>{savedAddresses.map((item:any)=><option key={item.id} value={item.id}>{item.label} · {item.line1}, {item.city}{item.isDefault?" (Default)":""}</option>)}</select></label>}
      <label>Recipient name<input value={address.recipientName} onChange={e=>setAddress({...address,recipientName:e.target.value})}/></label>
      <label>Phone<input value={address.phone||profile?.phone||""} onChange={e=>setAddress({...address,phone:e.target.value})}/></label>
      <label>Address line<input value={address.line1} onChange={e=>setAddress({...address,line1:e.target.value})}/></label>
      <label>Address line 2<input value={address.line2} onChange={e=>setAddress({...address,line2:e.target.value})}/></label>
      <div className="address-row"><label>City<input value={address.city} onChange={e=>setAddress({...address,city:e.target.value})}/></label><label>State code<input maxLength={2} value={address.stateCode} onChange={e=>setAddress({...address,stateCode:e.target.value.toUpperCase()})}/></label></div>
      <div className="address-row"><label>Postal code<input value={address.postalCode} onChange={e=>setAddress({...address,postalCode:e.target.value})}/></label><label>District<input value={address.district} onChange={e=>setAddress({...address,district:e.target.value})}/></label></div>
      {!guestToken&&<button className="secondary" type="button" onClick={saveCurrentAddress}>Save delivery address</button>}
      {!guestToken&&selectedAddressId&&<div className="address-actions"><button className="secondary" type="button" onClick={setSelectedAddressDefault}>Set as default</button><button className="secondary" type="button" onClick={deleteSelectedAddress}>Delete saved address</button></div>}
      <label>Delivery slot<select value={deliverySlotId} onChange={e=>setDeliverySlotId(e.target.value)}><option value="">First available / store default</option>{deliverySlots.map(slot=><option key={slot.id} value={slot.id}>{slot.label||new Date(slot.startsAt).toLocaleString()}</option>)}</select></label>
      <label>Promotion code (optional)<input value={promotionCode} onChange={e=>setPromotionCode(e.target.value)} placeholder="Enter coupon code"/></label>
      <label>Order note (optional)<textarea value={customerNote} onChange={e=>setCustomerNote(e.target.value)}/></label>
      <label>Payment method<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as "cash_on_delivery"|"online")}><option value="cash_on_delivery">Cash on delivery</option>{paymentConfig.enabled&&<option value="online">Pay online · {paymentConfig.providerCode}</option>}</select></label>
      <div className="payment-note"><strong>{paymentMethod==="online"?"Secure online payment":"Payment: Cash on delivery"}</strong><small>{paymentMethod==="online"?"You will be redirected to the configured payment provider. The order is confirmed only after a verified provider callback.":"Payment is due when your delivery arrives."}</small></div>
      {deliveryQuote&&<div className="cart-total"><span>Estimated delivery fee + tax (before promotion)</span><strong>{money(String(BigInt(deliveryQuote.deliveryFeeMinor??"0")+BigInt(deliveryQuote.deliveryTaxMinor??"0")),store.currencyCode)}</strong></div>}
      <button onClick={checkout} disabled={checkoutBusy||!store.deliveryEnabled}>{checkoutBusy?"Processing…":paymentMethod==="online"?"Continue to secure payment":"Place order · Cash on delivery"}</button>
     </>}
    </div>
   </div>
  </section>}
  {paymentStatus&&<section className="confirmation"><h2>Payment status</h2><p>{paymentStatus.paymentStatus} · Order {paymentStatus.orderNumber} · {paymentStatus.orderStatus}</p>{paymentStatus.paymentStatus==="pending"&&((paymentStatus.sessionExpiresAt&&Date.parse(paymentStatus.sessionExpiresAt)<=Date.now())||(paymentStatus.sessionLastErrorCode&&(!paymentStatus.sessionRetryAfter||Date.parse(paymentStatus.sessionRetryAfter)<=Date.now())))&&<button onClick={retryPaymentSession}>Renew secure payment session</button>}{paymentStatus.paymentStatus==="failed"&&cartCount>0&&<button onClick={preparePaymentRetry}>Prepare a new payment attempt</button>}</section>}
  {orderConfirmation&&<section className="confirmation"><h2>Order placed</h2><p>Order {orderConfirmation.orderNumber||orderConfirmation.id} · {orderConfirmation.status}</p><p>Payment due on delivery · {money(String(orderConfirmation.totalMinor??orderConfirmation.total_minor??0),store.currencyCode)}</p><button onClick={()=>setOrderConfirmation(null)}>Continue shopping</button></section>}
  {accessToken&&<section className="orders-section preferences-section"><h2>Communication preferences</h2>
   <p>Choose which customer updates the store may send to your verified email or mobile number.</p>
   <label className="preference-row"><input type="checkbox" checked={preferences.orderUpdates} onChange={e=>setPreferences({...preferences,orderUpdates:e.target.checked})}/> <span><strong>Order and delivery updates</strong><small>Confirmation, payment and fulfilment status messages</small></span></label>
   <label className="preference-row"><input type="checkbox" checked={preferences.promotions} onChange={e=>setPreferences({...preferences,promotions:e.target.checked})}/> <span><strong>Promotional emails</strong><small>Optional marketing email consent; changing this choice records a consent event</small></span></label>
   <label>Preferred language<select value={preferences.preferredLocale||""} onChange={e=>setPreferences({...preferences,preferredLocale:e.target.value||null})}><option value="en-IN">English (India)</option><option value="kn-IN">ಕನ್ನಡ</option><option value="hi-IN">हिन्दी</option></select></label>
   <button onClick={savePreferences} disabled={preferencesBusy}>{preferencesBusy?"Saving…":"Save preferences"}</button>
  </section>}
  {(accessToken||guestToken)&&<section className="orders-section"><h2>{guestToken&&!accessToken?"Guest order history":"Your orders"}</h2>{orders.length?orders.map(order=><article className="order-card" key={order.id}>
    <div><strong>{order.orderNumber}</strong><small>{order.status} · {order.paymentStatus}</small></div><strong>{money(order.totalMinor,order.currencyCode||store.currencyCode)}</strong>{accessToken&&<button className="secondary" disabled={orderDetailBusy} onClick={()=>void loadOrderDetails(order.id)}>View tax breakdown</button>}
    {["awaiting_payment","confirmed"].includes(order.status)&&order.paymentStatus!=="paid"&&<button className="secondary" onClick={()=>cancelOrder(order.id)}>Cancel order</button>}
    {order.paymentStatus==="paid"&&["confirmed","processing","ready_for_pickup","out_for_delivery","completed"].includes(order.status)&&<><button className="secondary" onClick={()=>requestOrderCancellation(order.id,order.status==="completed")}>Request cancellation / return</button><button className="secondary" onClick={()=>loadOrderDisputes(order.id)}>Payment dispute status</button></>}{order.paymentStatus==="paid"&&order.status==="completed"&&<button className="secondary" disabled={exchangeQuoteBusy} onClick={()=>void requestOrderExchange(order.id)}>Request exchange</button>}
   </article>):<p className="empty">No orders yet.</p>}{selectedDisputeOrder&&<div className="notice"><strong>Disputes for order {selectedDisputeOrder}</strong>{orderDisputes.length?orderDisputes.map(d=><p key={d.id}>{d.providerCode} · {d.providerDisputeId} · {d.status} · {money(d.amountMinor,d.currencyCode)}{d.evidenceDueAt?" · Evidence due "+new Date(d.evidenceDueAt).toLocaleString():""}</p>):<p>No payment disputes reported.</p>}</div>}</section>}
  {exchangeQuote&&<section className="orders-section"><h2>Exchange quote · {exchangeQuote.status}</h2><p>Returned value: {money(String(exchangeQuote.returnedValueMinor),exchangeQuote.currencyCode)}</p><p>Replacement value: {money(String(exchangeQuote.replacementValueMinor),exchangeQuote.currencyCode)}</p><p>Difference: {money(String(exchangeQuote.differenceMinor),exchangeQuote.currencyCode)} · {exchangeQuote.settlementType}</p><p>Quote expires: {new Date(exchangeQuote.expiresAt).toLocaleString()}</p>{exchangeQuote.settlement&&<p>Settlement intent: {String((exchangeQuote.settlement as any).status)} · {money(String((exchangeQuote.settlement as any).amountMinor??"0"),exchangeQuote.currencyCode)}</p>}{exchangeQuote.status==="quoted"&&<div className="actions"><button disabled={exchangeQuoteBusy} onClick={()=>void acceptExchangeQuote()}>Accept exchange quote</button><button className="secondary" disabled={exchangeQuoteBusy} onClick={()=>void cancelExchangeQuote()}>Cancel quote</button></div>}<button className="secondary" onClick={()=>{setExchangeQuote(null);setExchangeOrderId("");}}>Close quote</button></section>}{selectedOrderDetail&&<section className="orders-section invoice-summary">
   <div className="section-head no-print"><div><h2>Order tax summary</h2><p>Store {selectedOrderDetail.order?.store_name} · Order {selectedOrderDetail.order?.order_number}</p></div><div className="actions"><button className="secondary" onClick={()=>window.print()}>Print tax summary</button><button className="secondary" onClick={()=>setSelectedOrderDetail(null)}>Close</button></div></div>
   <p><strong>{selectedOrderDetail.order?.status}</strong> · {selectedOrderDetail.order?.payment_status} · {selectedOrderDetail.order?.fulfilment_method}</p>
   <h3>Items</h3><div className="table-wrap"><table><thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Unit</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead><tbody>{(selectedOrderDetail.lines??[]).map((line:any)=><tr key={line.line_number}><td>{line.product_name}</td><td>{line.sku}</td><td>{line.quantity}</td><td>{money(String(line.unit_price_minor),selectedOrderDetail.order.currency_code)}</td><td>{money(String(line.taxable_minor),selectedOrderDetail.order.currency_code)}</td><td>{money(String(line.tax_minor),selectedOrderDetail.order.currency_code)}</td><td>{money(String(line.total_minor),selectedOrderDetail.order.currency_code)}</td></tr>)}</tbody></table></div>
   <h3>Tax and charge breakdown</h3><div className="invoice-breakdown">
    <p><span>Merchandise subtotal</span><strong>{money(String(selectedOrderDetail.order?.subtotal_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Merchandise GST</span><strong>{money(String(selectedOrderDetail.order?.tax_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Delivery service charge (taxable value)</span><strong>{money(String(selectedOrderDetail.order?.delivery_taxable_minor??selectedOrderDetail.order?.delivery_fee_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Delivery CGST</span><strong>{money(String(selectedOrderDetail.order?.delivery_cgst_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Delivery SGST</span><strong>{money(String(selectedOrderDetail.order?.delivery_sgst_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Delivery IGST</span><strong>{money(String(selectedOrderDetail.order?.delivery_igst_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Delivery cess</span><strong>{money(String(selectedOrderDetail.order?.delivery_cess_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Total delivery GST</span><strong>{money(String(selectedOrderDetail.order?.delivery_tax_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p><span>Discount</span><strong>−{money(String(selectedOrderDetail.order?.discount_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
    <p className="invoice-grand-total"><span>Order total</span><strong>{money(String(selectedOrderDetail.order?.total_minor??"0"),selectedOrderDetail.order?.currency_code)}</strong></p>
   </div>
   {selectedOrderDetail.delivery&&<><h3>Delivery fulfilment</h3><p>{selectedOrderDetail.delivery.status}{selectedOrderDetail.delivery.carrierCode?` · Carrier ${String(selectedOrderDetail.delivery.carrierCode).toUpperCase()} · Provider ${String(selectedOrderDetail.delivery.providerStatus??selectedOrderDetail.delivery.carrierBookingStatus??"Booking created").replaceAll("_"," ")} · AWB ${selectedOrderDetail.delivery.carrierTrackingCode??selectedOrderDetail.delivery.trackingCode??"Pending"}`:` · Tracking ${selectedOrderDetail.delivery.trackingCode??"Not assigned"}`}</p><p>Delivery slot: {selectedOrderDetail.delivery.slotStartsAt?new Date(selectedOrderDetail.delivery.slotStartsAt).toLocaleString():"Not scheduled"}</>}
   {(selectedOrderDetail.returnRequests??[]).length>0&&<><h3>Return and cancellation requests</h3>{selectedOrderDetail.returnRequests.map((request:any)=><article className="campaign" key={request.id}><strong>{String(request.requestType??"request").toUpperCase()} · {request.status}</strong><p>{request.reason}</p>{request.reversePickup&&<p>Delhivery reverse pickup: {String(request.reversePickup.providerStatus??request.reversePickup.status).replaceAll("_"," ")} · AWB {request.reversePickup.trackingCode??"Awaiting waybill"} · Pickup location {request.reversePickup.pickupLocation}</p>}{request.resolutionNote&&<p>Store response: {request.resolutionNote}</p>}</article>)}</>}
   {selectedOrderDetail.deliveryEvidence?.proof&&<><h3>Proof of delivery</h3><p>Recipient: {selectedOrderDetail.deliveryEvidence.proof.recipientName} · Verified {new Date(selectedOrderDetail.deliveryEvidence.proof.verifiedAt).toLocaleString()}</p><p>Signature: {selectedOrderDetail.deliveryEvidence.proof.signatureText}</p><p>Driver: {selectedOrderDetail.deliveryEvidence.proof.driverName??"Assigned driver"} · {selectedOrderDetail.deliveryEvidence.proof.photoAvailable?"Photo evidence attached":"No photo attached"}</p></>}
   {selectedOrderDetail.delivery&&<><h3>Report a delivery issue</h3><div className="fields"><label>Issue type<select value={deliveryDisputeCategory} onChange={e=>setDeliveryDisputeCategory(e.target.value)}>{["not_received","damaged","missing_items","wrong_recipient","late_delivery","other"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label><label>Describe the issue<textarea value={deliveryDisputeDescription} onChange={e=>setDeliveryDisputeDescription(e.target.value)} rows={3} maxLength={1200}/></label></div><button disabled={orderDetailBusy||deliveryDisputeDescription.trim().length<10} onClick={()=>void submitDeliveryDispute(selectedOrderDetail.order.id)}>Submit delivery issue</button>
   <h4>Delivery issue history</h4>{(selectedOrderDetail.deliveryEvidence?.disputes??[]).length?(selectedOrderDetail.deliveryEvidence.disputes.map((d:any)=><p key={d.id}>{d.category.replaceAll("_"," ")} · {d.status} · {new Date(d.createdAt).toLocaleString()}{d.resolutionNote?" · "+d.resolutionNote:""}</p>)):<p>No delivery issues reported.</p>}</>}
   <p className="sub">This is an order tax summary derived from the recorded order tax snapshot, not a substitute for a legally issued GST tax invoice.</p>
  </section>}
  {(accessToken||guestToken)&&<section className="orders-section loyalty-section"><h2>Store rewards</h2>{loyaltySummary?.account||loyaltySummary?.balancePoints!=null?<><div className="loyalty-balance"><strong>{loyaltySummary.balancePoints??loyaltySummary.account?.balancePoints??"0"}</strong><span>Available points</span></div><p>Lifetime earned: {loyaltySummary.lifetimeEarned??loyaltySummary.account?.lifetimeEarned??"0"} · Redeemed: {loyaltySummary.lifetimeRedeemed??loyaltySummary.account?.lifetimeRedeemed??"0"}</p>{(loyaltySummary.ledger||[]).slice(0,8).map((entry:any)=><div className="loyalty-entry" key={entry.id}><span>{entry.entryType} · {entry.note||entry.referenceType}</span><strong>{Number(entry.pointsDelta)>0?"+":""}{entry.pointsDelta}</strong></div>)}</>:<p>Join this store’s rewards programme by completing a paid order. Points are credited after order completion.</p>}<div className="redemption-panel"><h3>Redeem points</h3><label>Points to use<input inputMode="numeric" value={redemptionPointsInput} onChange={e=>{setRedemptionPointsInput(e.target.value.replace(/[^0-9]/g,""));setRedemptionQuote(null);}} placeholder="Enter points"/></label><button className="secondary" onClick={quoteLoyaltyRedemption} disabled={!redemptionPointsInput||!(/^[1-9][0-9]*$/.test(redemptionPointsInput))}>Quote points discount</button>{redemptionQuote&&<p>{redemptionQuote.points} points · discount {money(redemptionQuote.discountMinor,store.currencyCode)} <button className="link" onClick={()=>{setRedemptionQuote(null);setRedemptionPointsInput("");}}>Remove</button></p>}</div><div className="referral-panel"><h3>Invite friends</h3>{referralSummary?.code?<><p>Your referral code</p><strong className="referral-code">{referralSummary.code}</strong><p>{referralSummary.invited} invited · {referralSummary.rewarded} qualified</p></>:<p>Referral rewards are available when this store activates its referral programme.</p>}<label>Have a referral code?<input value={referralCodeInput} onChange={e=>setReferralCodeInput(e.target.value.toUpperCase())} maxLength={24} placeholder="Enter referral code"/></label><button className="secondary" onClick={applyReferralCode} disabled={!referralCodeInput.trim()}>Apply referral code</button><small>Referral bonuses are issued only after the referred customer completes and pays for an eligible first order.</small></div></section>}
  {error&&<p className="inline-error">{error}</p>}{notice&&<p className="inline-notice">{notice}</p>}
  {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="modal" onClick={e=>e.stopPropagation()}>
   <button className="close" onClick={()=>setSelected(null)}>×</button><h2>{selected.name}</h2><p>{selected.description||selected.variantName||selected.sku}</p>
   <p>{selected.price?money(selected.price.totalMinor,selected.price.currencyCode):"Price unavailable"}</p>
   <p>{selected.availability==="in_stock"?"Available at this store":"Currently unavailable"}</p>
  </section></div>}
  <footer>Questions? {store.supportEmail||store.supportPhone||"Contact the store"} · {store.displayName}</footer>
 </div>;
}
