import {useEffect,useMemo,useState} from "react";
type Store={slug:string;storeCode:string;displayName:string;tagline:string|null;description:string|null;
 primaryColor:string;accentColor:string;currencyCode:string;locale:string;supportEmail:string|null;supportPhone:string|null;
 deliveryEnabled:boolean;pickupEnabled:boolean;minimumOrderMinor:string;seoTitle:string|null;seoDescription:string|null};
type Category={id:string;name:string;code:string};
type Product={productId:string;categoryId:string|null;variantId:string;name:string;description:string|null;sku:string;variantName:string|null;
 unitSymbol:string;availableQuantity:string;availability:"in_stock"|"out_of_stock";price:null|{currencyCode:string;totalMinor:string;sellingPriceMinor:string;taxMinor:string}};
const api=(import.meta.env.VITE_API_BASE_URL??"http://localhost:8080/api").replace(/\/$/,"");
export function StorefrontApp(){
 const [,tenantSlug,storeSlug,storeCode]=window.location.pathname.split("/");
 const [store,setStore]=useState<Store|null>(null),[products,setProducts]=useState<Product[]>([]),[categories,setCategories]=useState<Category[]>([]),[categoryId,setCategoryId]=useState(""),[search,setSearch]=useState("");
 const [cart,setCart]=useState<Record<string,number>>({}),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [selected,setSelected]=useState<Product|null>(null);
 const cartCount=Object.values(cart).reduce((a,b)=>a+b,0);
 const money=(minor:string,currency="INR")=>new Intl.NumberFormat(store?.locale||"en-IN",{style:"currency",currency,maximumFractionDigits:2}).format(Number(minor)/100);
 useEffect(()=>{if(!tenantSlug||!storeSlug||!storeCode){setError("Store URL must include tenant slug, storefront slug and store code.");setLoading(false);return;}
  Promise.all([fetch(`${api}/public/storefront/${tenantSlug}/${storeSlug}/${storeCode}`).then(r=>{if(!r.ok)throw new Error("Storefront is not available.");return r.json();}),
   fetch(`${api}/public/storefront/${tenantSlug}/${storeSlug}/${storeCode}/products`).then(r=>{if(!r.ok)throw new Error("Products could not be loaded.");return r.json();}),
   fetch(`${api}/public/storefront/${tenantSlug}/${storeSlug}/${storeCode}/categories`).then(r=>r.ok?r.json():{data:[]})])
   .then(([s,p,c])=>{setStore(s.data);setProducts(p.data);setCategories(c.data);document.title=s.data.seoTitle||s.data.displayName;let meta=document.querySelector('meta[name="description"]');if(!meta){meta=document.createElement("meta");meta.setAttribute("name","description");document.head.appendChild(meta);}meta.setAttribute("content",s.data.seoDescription||s.data.tagline||s.data.displayName);})
   .catch(e=>setError(String(e.message||e))).finally(()=>setLoading(false));
 },[tenantSlug,storeSlug,storeCode]);
 const filtered=useMemo(()=>products.filter(p=>`${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase())&&(!categoryId||p.categoryId===categoryId)),[products,search]);
 const add=(p:Product)=>setCart(old=>({...old,[p.variantId]:(old[p.variantId]||0)+1}));
 const total=products.reduce((sum,p)=>sum+(Number(p.price?.totalMinor||0)*(cart[p.variantId]||0)),0);
 if(loading)return <main className="center">Loading store…</main>;
 if(error||!store)return <main className="center error">{error||"Storefront unavailable"}</main>;
 return <div className="app" style={{"--brand":store.primaryColor,"--accent":store.accentColor} as React.CSSProperties}>
  <header className="top"><div><strong>{store.displayName}</strong><small>{store.tagline}</small></div>
   <div className="cart-pill">Cart · {cartCount} items</div></header>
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
  {cartCount>0&&<aside className="cart-summary"><div><strong>{cartCount} item(s)</strong><small>Estimated total · {money(String(total),store.currencyCode)}</small></div>
   <button onClick={()=>alert("Checkout is introduced in P21. Your cart remains on this page.")}>Continue</button></aside>}
  {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="modal" onClick={e=>e.stopPropagation()}>
   <button className="close" onClick={()=>setSelected(null)}>×</button><h2>{selected.name}</h2><p>{selected.description||selected.variantName||selected.sku}</p>
   <p>{selected.price?money(selected.price.totalMinor,selected.price.currencyCode):"Price unavailable"}</p>
   <p>{selected.availability==="in_stock"?"Available at this store":"Currently unavailable"}</p>
  </section></div>}
  <footer>Questions? {store.supportEmail||store.supportPhone||"Contact the store"} · {store.displayName}</footer>
 </div>;
}
