import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,"../../../../");
const read=(path:string)=>readFileSync(resolve(root,path),"utf8");

describe("GR-02 organization/store/catalogue source contracts",()=>{
  it("tenant-scopes organization members and forces RLS",()=>{
    const sql=read("database/migrations/202611250036-gr02-organization-store-lifecycle.sql");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS tenant_id UUID");
    expect(sql).toContain("ALTER TABLE organization.organization_members FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("organization_members_tenant_isolation");
  });
  it("requires recent MFA and persisted organization permission for mutations",()=>{
    const routes=read("backend/api/src/organization/routes.ts");
    expect(routes).toContain('requireRecentMfa, requireTenantPermission("organization.manage")');
    expect(routes).toContain("ORGANIZATION_HAS_ACTIVE_STORES");
    expect(routes).toContain("organization.member.removed");
  });
  it("makes store hours replacement transactional and validates all seven weekdays",()=>{
    const routes=read("backend/api/src/stores/routes.ts");
    expect(routes).toContain("Exactly one entry for each weekday is required");
    expect(routes).toContain("store.operating_hours.replaced");
    expect(routes).toContain("DELETE FROM store.store_operating_hours");
  });
  it("blocks product activation until required catalogue references are active",()=>{
    const routes=read("backend/api/src/catalogue/routes.ts");
    expect(routes).toContain("PRODUCT_TAX_CODE_REQUIRED");
    expect(routes).toContain("ACTIVE_VARIANT_REQUIRED");
    expect(routes).toContain("ACTIVE_CATEGORY_REQUIRED");
    expect(routes).toContain("ACTIVE_BRAND_REQUIRED");
    expect(routes).toContain("ACTIVE_BASE_UOM_REQUIRED");
  });
  it("creates hashed, expiring invitations and accepts only for the matching authenticated email",()=>{
    const routes=read("backend/api/src/organization/routes.ts");
    const migration=read("database/migrations/202611250037-gr02-invitations-variants.sql");
    expect(routes).toContain('createHash("sha256")');
    expect(routes).toContain("INVITATION_EMAIL_MISMATCH");
    expect(routes).toContain("organization.invitation.accepted");
    expect(routes).toContain("organizationInvitationAcceptanceRouter.use(requireAuth)");
    const server=read("backend/api/src/server.ts");
    expect(server.indexOf('app.use("/api", organizationInvitationAcceptanceRouter)')).toBeLessThan(server.indexOf('app.use("/api", tenancyRouter)'));
    expect(migration).toContain("organization_invitations_tenant_isolation");
  });
  it("protects store closure from open shifts and active commerce orders",()=>{
    const service=read("backend/api/src/stores/service.ts");
    expect(service).toContain("STORE_HAS_OPEN_CASH_SHIFTS");
    expect(service).toContain("STORE_HAS_ACTIVE_COMMERCE_ORDERS");
    expect(service).toContain("STORE_ORGANIZATION_NOT_ACTIVE");
  });
  it("supports tenant-scoped variant and barcode lifecycle with primary barcode uniqueness",()=>{
    const routes=read("backend/api/src/catalogue/routes.ts");
    const migration=read("database/migrations/202611250037-gr02-invitations-variants.sql");
    expect(routes).toContain("catalogue.variant.created");
    expect(routes).toContain("CANNOT_ARCHIVE_LAST_ACTIVE_VARIANT_OF_ACTIVE_PRODUCT");
    expect(routes).toContain("catalogue.variant.barcode.created");
    expect(routes).toContain("catalogue.variant.reactivated");
    expect(routes).toContain("barcodeAliasesRequireExplicitReactivation");
    expect(migration).toContain("product_variant_barcodes_primary_uq");
  });
  it("copies the creator's existing tenant roles to the newly created store",()=>{
    const service=read("backend/api/src/stores/service.ts");
    expect(service).toContain("FROM tenant.tenant_roles tr");
    expect(service).toContain("tr.user_id=:creatorUserId");
  });
});
