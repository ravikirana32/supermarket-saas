import express from "express";
import cors, { type CorsOptions } from "cors";
import { env } from "./config/env.js";
import { sequelize } from "./db/index.js";
import { createHealthRouter } from "./health/routes.js";
import { securityHeaders } from "./security/security-headers.js";
import { httpMetricsMiddleware, createMetricsRouter } from "./observability/metrics.js";
import { authRouter } from "./auth/routes.js";
import { mfaRouter } from "./auth/mfa-routes.js";
import { customerRegistrationRouter } from "./auth/customer-routes.js";
import { tenancyRouter } from "./tenancy/routes.js";
import { storesRouter } from "./stores/routes.js";
import { organizationRouter, organizationInvitationAcceptanceRouter } from "./organization/routes.js";
import { platformRouter } from "./platform/routes.js";
import { auditIntegrityP207Router } from "./platform/audit-integrity-p207-routes.js";
import { auditIntegrityP208Router } from "./platform/audit-integrity-p208-routes.js";
import { auditIntegrityP209Router } from "./platform/audit-integrity-p209-routes.js";
import { auditIntegrityP210Router } from "./platform/audit-integrity-p210-routes.js";
import { auditIntegrityP211Router } from "./platform/audit-integrity-p211-routes.js";
import { auditIntegrityP212Router } from "./platform/audit-integrity-p212-routes.js";
import { auditIntegrityP219Router } from "./platform/audit-integrity-p219-routes.js";
import { commercializationRouter, subscriptionWebhookRouter } from "./platform/commercialization-routes.js";
import { catalogueRouter } from "./catalogue/routes.js";
import { pricingRouter } from "./pricing/routes.js";
import { inventoryRouter } from "./inventory/routes.js";
import { batchRouter } from "./inventory/batch-routes.js";
import { warehouseOpsRouter } from "./warehouse-ops/routes.js";
import { procurementRouter } from "./procurement/routes.js";
import { procurementGr6Router } from "./procurement/gr6-routes.js";
import { supplierPortalRouter } from "./procurement/supplier-portal-routes.js";
import { replenishmentRouter } from "./replenishment/routes.js";
import { replenishmentGr6Router } from "./replenishment/gr6-routes.js";
import { inventoryReportingRouter } from "./inventory-reporting/routes.js";
import { posRouter } from "./pos/routes.js";
import { billingRouter } from "./billing/routes.js";
import { billingAdvancedRouter } from "./billing/advanced-routes.js";
import { cashRouter } from "./cash/routes.js";
import { syncRouter } from "./sync/routes.js";
import { storefrontRouter } from "./storefront/routes.js";
import { discoveryRouter } from "./storefront/discovery-routes.js";
import { commerceRouter } from "./commerce/routes.js";
import { loyaltyRouter } from "./loyalty/routes.js";
import { customerRouter } from "./commerce/customer-routes.js";
import { customerPrivacyAdminRouter } from "./commerce/customer-privacy-admin-routes.js";
import { customerPushRouter } from "./commerce/customer-push-routes.js";
import { marketplaceRouter } from "./marketplace/routes.js";
import { marketplaceRazorpayRouter } from "./marketplace/razorpay-routes.js";
import { marketplaceRouteAdminRouter } from "./marketplace/razorpay-route-admin-routes.js";
import { deliveryRouter } from "./delivery/routes.js";
import { financeRouter } from "./finance/routes.js";
import { rateLimit } from "./security/rate-limit.js";
import { requestContext } from "./security/request-context.js";
import { emailDeliveryWebhookRouter } from "./notifications/email-webhook.js";
import { refundDisputeWebhookRouter } from "./billing/refund-dispute-webhook.js";

const app = express();
app.disable("x-powered-by");
app.use(securityHeaders(env.NODE_ENV === "production"));
app.set("trust proxy", env.TRUST_PROXY_HOPS);
const allowedOrigins=new Set(env.CORS_ORIGIN.split(",").map(value=>value.trim()).filter(Boolean));
const corsOptions:CorsOptions={
 origin:(origin,callback)=>{
  if(!origin || origin==="null" || allowedOrigins.has(origin)) return callback(null,true);
  return callback(new Error("CORS_ORIGIN_NOT_ALLOWED"));
 },
 methods:["GET","POST","PUT","PATCH","DELETE","OPTIONS"],
 allowedHeaders:["Content-Type","Authorization","x-tenant-slug","x-store-id","x-pos-terminal-id","x-pos-terminal-secret","x-payment-signature","x-email-webhook-signature","x-sms-webhook-signature","x-dispute-signature","x-carrier-signature","x-guest-checkout-token"],
 credentials:true
};
app.use(cors(corsOptions));
app.use(requestContext);
app.use(httpMetricsMiddleware);
app.use("/internal/metrics",createMetricsRouter({enabled:env.METRICS_ENABLED==="true",bearerToken:env.METRICS_BEARER_TOKEN}));
app.use(express.json({ limit: "1mb", verify:(req,_res,buf)=>{ (req as express.Request & {rawBody?:Buffer}).rawBody=Buffer.from(buf); } }));
app.use("/api/auth", rateLimit({ windowMs: 60_000, max: 30, key: req => {
  const identity = typeof req.body?.identifier === "string" ? req.body.identifier.trim().toLowerCase()
    : typeof req.body?.challengeToken === "string" ? req.body.challengeToken : req.path;
  return `${req.ip ?? "unknown"}:${identity}`;
} }));
app.use(createHealthRouter({ checkDatabase: async () => { await sequelize.authenticate(); } }));
app.use("/api", customerRegistrationRouter);
app.use("/api/auth", authRouter);
app.use("/api/auth", mfaRouter);
app.use("/api", organizationInvitationAcceptanceRouter);
app.use("/api", tenancyRouter);
app.use("/api", storesRouter);
app.use("/api", organizationRouter);
app.use("/api", platformRouter);
app.use("/api", auditIntegrityP207Router);
app.use("/api", auditIntegrityP208Router);
app.use("/api", auditIntegrityP209Router);
app.use("/api", auditIntegrityP210Router);
app.use("/api", auditIntegrityP211Router);
app.use("/api", auditIntegrityP212Router);
app.use("/api", auditIntegrityP219Router);
app.use("/api", subscriptionWebhookRouter);
app.use("/api", emailDeliveryWebhookRouter);
app.use("/api", refundDisputeWebhookRouter);
app.use("/api", commercializationRouter);
app.use("/api", catalogueRouter);
app.use("/api", pricingRouter);
app.use("/api", inventoryRouter);
app.use("/api", batchRouter);
app.use("/api", warehouseOpsRouter);
app.use("/api", procurementRouter);
app.use("/api", procurementGr6Router);
app.use("/api", supplierPortalRouter);
app.use("/api", replenishmentRouter);
app.use("/api", replenishmentGr6Router);
app.use("/api", inventoryReportingRouter);
app.use("/api", posRouter);
app.use("/api", billingRouter);
app.use("/api", billingAdvancedRouter);
app.use("/api", cashRouter);
app.use("/api", syncRouter);
app.use("/api", discoveryRouter);
app.use("/api", storefrontRouter);
app.use("/api", customerRouter);
app.use("/api", customerPrivacyAdminRouter);
app.use("/api", customerPushRouter);
app.use("/api", deliveryRouter);
app.use("/api", financeRouter);
app.use("/api", marketplaceRouter);
app.use("/api", marketplaceRazorpayRouter);
app.use("/api", marketplaceRouteAdminRouter);
app.use("/api", commerceRouter);
app.use("/api", loyaltyRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  // Avoid returning SQL, tokens, or stack details to clients.
  console.error("request_failed", error);
  const statusCode = typeof error === "object" && error !== null &&
    "statusCode" in error && Number.isInteger((error as {statusCode?: unknown}).statusCode)
      ? Number((error as {statusCode: number}).statusCode) : 500;
  const safeCode = statusCode >= 400 && statusCode < 500 &&
    typeof error === "object" && error !== null && "message" in error
      ? String((error as {message: unknown}).message) : "INTERNAL_SERVER_ERROR";
  return res.status(statusCode).json({ error: safeCode });
});
export default app;
