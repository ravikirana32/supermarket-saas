import fs from "node:fs";
import path from "node:path";

const workflows = [
  { id:"customer-checkout", label:"Customer browse, cart, quote, checkout and order", file:"backend/api/src/commerce/routes.ts", required:["/commerce/carts","/commerce/carts/:cartId/lines","/commerce/delivery/quote","/commerce/checkout","/commerce/orders", "idempotencyKey","checkoutCart","confirmOrderPayment","commerce.cart.manage","commerce.order.read"] },
  { id:"public-storefront", label:"Public storefront discovery and catalogue", file:"backend/api/src/storefront/routes.ts", required:["/public/storefront/:tenantSlug/:storeSlug/:storeCode","/categories","/products","getPublicStorefront","listPublicProducts","rateLimit"] },
  { id:"pos-checkout", label:"POS terminal, catalogue, pricing and payment checkout", file:"backend/api/src/billing/routes.ts", required:["/billing/quote","/billing/checkout","/billing/bills/:billId/receipt","idempotencyKey","resolvePosTerminal","billing.checkout.create","billing.bill.read"] },
  { id:"inventory-control", label:"Inventory receiving, reservation, fulfilment and stocktake", file:"backend/api/src/inventory/routes.ts", required:["/inventory/receipts","/inventory/reservations","/inventory/reservations/:reservationId/fulfill","/inventory/stocktakes","/inventory/stocktakes/:stocktakeId/finalize","idempotencyKey","inventory.stock.receive","inventory.stock.reserve"] },
  { id:"procurement", label:"Supplier, purchase order and supplier returns", file:"backend/api/src/procurement/routes.ts", required:["/procurement/suppliers","/procurement/purchase-orders","/procurement/purchase-orders/:purchaseOrderId/mark-submitted","/procurement/supplier-returns","procurement.po.manage","procurement.supplier.manage"] },
  { id:"replenishment", label:"Replenishment policy, run approval and conversion", file:"backend/api/src/replenishment/routes.ts", required:["/replenishment/policies","/replenishment/runs","/replenishment/runs/:runId/approve","/replenishment/runs/:runId/convert","replenishment.run.create","replenishment.run.approve","replenishment.run.convert"] },
  { id:"delivery-fulfilment", label:"Delivery zone, slot, driver assignment and status lifecycle", file:"backend/api/src/delivery/routes.ts", required:["/delivery/zones","/delivery/slots/generate","/deliveries/:deliveryId/assign","/deliveries/:deliveryId/status","/delivery/driver/jobs","delivery.manage"] },
  { id:"financial-posting", label:"Financial journals, source postings and reconciliation", file:"backend/api/src/finance/routes.ts", required:["/finance/journals","/finance/journals/:journalId/post","/finance/journals/:journalId/reverse","/finance/source-postings","/finance/reports/trial-balance","finance.journal.manage","finance.journal.read"] }
];

export function buildWorkflowContractReport(root=process.cwd()) {
  const server=fs.readFileSync(path.join(root,"backend/api/src/server.ts"),"utf8");
  const results=workflows.map(flow=>{
    const source=fs.readFileSync(path.join(root,flow.file),"utf8");
    const missing=flow.required.filter(token=>!source.includes(token));
    const routerName=path.basename(flow.file,".ts").replace(/-([a-z])/g,(_,c)=>c.toUpperCase())+"Router";
    const mounted=server.includes(`app.use("/api", ${routerName})`);
    if(!mounted) missing.push("server mount: "+routerName);
    return {id:flow.id,label:flow.label,file:flow.file,status:missing.length?"FAIL":"PASS",missing};
  });
  return {phase:"P226",workflowCount:results.length,passed:results.filter(x=>x.status==="PASS").length,failed:results.filter(x=>x.status!=="PASS").length,workflows:results};
}

if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
 const report=buildWorkflowContractReport();const json=JSON.stringify(report,null,2);console.log(json);
 if(process.env.P226_REPORT_PATH)fs.writeFileSync(process.env.P226_REPORT_PATH,json+"\n",{mode:0o600});
 if(process.argv.includes("--strict")&&report.failed)process.exitCode=1;
}
