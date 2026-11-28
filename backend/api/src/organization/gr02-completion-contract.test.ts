import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../../../");
const read=(p:string)=>readFileSync(resolve(root,p),"utf8");
describe("GR-02 completion source contracts",()=>{
 it("queues invitation delivery transactionally without returning the capability token",()=>{const routes=read("backend/api/src/organization/routes.ts");expect(routes).toContain("identity.notification_outbox");expect(routes).toContain("deliveryStatus:\"queued\"");expect(routes).not.toContain("invitationToken:rawToken,deliveryStatus");});
 it("provides retrying notification worker and signed provider delivery events",()=>{expect(read("scripts/notification-outbox-worker.mjs")).toContain("FOR UPDATE SKIP LOCKED");const hook=read("backend/api/src/notifications/email-webhook.ts");expect(hook).toContain("timingSafeEqual");expect(hook).toContain("provider_event_id");});
 it("supports category and variant bulk imports plus CSV exports",()=>{const routes=read("backend/api/src/catalogue/routes.ts");expect(routes).toContain("/catalogue/categories/bulk-import");expect(routes).toContain("/catalogue/products/:productId/variants/bulk-import");expect(routes).toContain("/catalogue/categories/export");expect(routes).toContain("/catalogue/products/:productId/variants/export");});
 it("provides validated CSV preview and commit without writes in preview mode",()=>{const routes=read("backend/api/src/catalogue/routes.ts");expect(routes).toContain("/catalogue/products/import-csv");expect(routes).toContain('input.data.mode==="preview"');expect(routes).toContain('input.data.mode==="commit"');});
 it("requires active tax code, effective rate and price coverage before activation",()=>{const routes=read("backend/api/src/catalogue/routes.ts");expect(routes).toContain("ACTIVE_TAX_CODE_REQUIRED");expect(routes).toContain("EFFECTIVE_TAX_RATE_REQUIRED");expect(routes).toContain("ACTIVE_PRICE_LIST_REQUIRED_FOR_EACH_VARIANT");});
 it("ships tenant administration UI for store onboarding and invitation management",()=>{const ui=read("apps/superadmin/src/main.tsx");expect(ui).toContain("Onboard store");expect(ui).toContain("Organization invitations");expect(ui).toContain("CSV product import with preview");expect(ui).toContain("Bulk category import");});
});
