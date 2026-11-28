import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

export interface CreateStoreInput {
  organizationId: string; code: string; name: string;
  storeType: "supermarket" | "convenience" | "dark_store" | "warehouse" | "distribution_center";
  timezone?: string; currencyCode?: string; locale?: string; gstin?: string | null;
  email?: string | null; phone?: string | null;
  address: {
    line1: string; line2?: string | null; locality?: string | null; city: string;
    district?: string | null; stateCode: string; postalCode: string; countryCode?: string;
  };
}
export async function createStore(tenantId: string, input: CreateStoreInput, creatorUserId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const org = await sequelize.query<{ id: string }>(
      "SELECT id FROM organization.organizations WHERE id = :organizationId AND tenant_id = :tenantId",
      { replacements: { organizationId: input.organizationId, tenantId }, type: QueryTypes.SELECT, transaction }
    );
    if (!org.length) throw Object.assign(new Error("ORGANIZATION_NOT_FOUND"), { statusCode: 404 });
    const rows = await sequelize.query<{ id: string; code: string; name: string; status: string }>(
      `INSERT INTO store.stores
        (tenant_id, organization_id, code, name, store_type, timezone, currency_code, locale, gstin, email, phone)
       VALUES (:tenantId, :organizationId, :code, :name, :storeType, :timezone, :currencyCode, :locale, :gstin, :email, :phone)
       RETURNING id, code, name, status`,
      { replacements: {
        tenantId, organizationId: input.organizationId, code: input.code, name: input.name,
        storeType: input.storeType, timezone: input.timezone ?? "Asia/Kolkata",
        currencyCode: input.currencyCode ?? "INR", locale: input.locale ?? "en-IN",
        gstin: input.gstin ?? null, email: input.email ?? null, phone: input.phone ?? null
      }, type: QueryTypes.SELECT, transaction }
    );
    const store = rows[0];
    const creator = await sequelize.query<{ user_id: string }>(
      `INSERT INTO store.store_memberships(tenant_id,store_id,user_id,status)
       SELECT :tenantId,:storeId,tm.user_id,'active' FROM tenant.tenant_memberships tm
        WHERE tm.tenant_id=:tenantId AND tm.user_id=:creatorUserId AND tm.status='active'
       RETURNING user_id`,
      { replacements: { tenantId, storeId: store.id, creatorUserId }, type: QueryTypes.SELECT, transaction }
    );
    if (!creator.length) throw Object.assign(new Error("ACTIVE_TENANT_MEMBERSHIP_REQUIRED"), { statusCode: 409 });
    await sequelize.query(
      `INSERT INTO store.store_roles(tenant_id,store_id,user_id,role_id)
       SELECT tr.tenant_id,:storeId,tr.user_id,tr.role_id FROM tenant.tenant_roles tr
        WHERE tr.tenant_id=:tenantId AND tr.user_id=:creatorUserId
       ON CONFLICT DO NOTHING`,
      { replacements: { tenantId, storeId: store.id, creatorUserId }, transaction }
    );
    await sequelize.query(
      `INSERT INTO store.store_addresses
        (tenant_id, store_id, address_type, line1, line2, locality, city, district, state_code, postal_code, country_code)
       VALUES (:tenantId, :storeId, 'registered', :line1, :line2, :locality, :city, :district, :stateCode, :postalCode, :countryCode)`,
      { replacements: {
        tenantId, storeId: store.id, line1: input.address.line1, line2: input.address.line2 ?? null,
        locality: input.address.locality ?? null, city: input.address.city, district: input.address.district ?? null,
        stateCode: input.address.stateCode, postalCode: input.address.postalCode,
        countryCode: input.address.countryCode ?? "IN"
      }, transaction }
    );
    return store;
  });
}

export async function listStores(tenantId: string, organizationId?: string) {
  return withTenantTransaction(tenantId, transaction => sequelize.query(
    `SELECT s.id, s.organization_id, s.code, s.name, s.store_type, s.status,
            s.timezone, s.currency_code, s.locale, s.gstin, s.created_at
       FROM store.stores s
      WHERE s.tenant_id = :tenantId
        AND (:organizationId IS NULL OR s.organization_id = :organizationId)
      ORDER BY s.name`,
    { replacements: { tenantId, organizationId: organizationId ?? null }, type: QueryTypes.SELECT, transaction }
  ));
}

export async function updateStoreStatus(tenantId: string, storeId: string, status: "active" | "inactive" | "suspended" | "closed") {
  return withTenantTransaction(tenantId, async transaction => {
    const current = await sequelize.query<{ id: string; status: string; organization_status: string }>(
      `SELECT s.id,s.status,o.status AS organization_status FROM store.stores s
       JOIN organization.organizations o ON o.id=s.organization_id AND o.tenant_id=s.tenant_id
       WHERE s.id=:storeId AND s.tenant_id=:tenantId FOR UPDATE OF s`,
      { replacements: { storeId, tenantId }, type: QueryTypes.SELECT, transaction }
    );
    if (!current.length) throw Object.assign(new Error("STORE_NOT_FOUND"), { statusCode: 404 });
    if (status === "active" && current[0].organization_status !== "active")
      throw Object.assign(new Error("STORE_ORGANIZATION_NOT_ACTIVE"), { statusCode: 409 });
    if (["inactive", "suspended", "closed"].includes(status)) {
      const shifts = await sequelize.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM cash.shifts WHERE tenant_id=:tenantId AND store_id=:storeId AND status='open'`,
        { replacements: { tenantId, storeId }, type: QueryTypes.SELECT, transaction }
      );
      if (shifts[0]?.count) throw Object.assign(new Error("STORE_HAS_OPEN_CASH_SHIFTS"), { statusCode: 409 });
      const orders = await sequelize.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM commerce.orders WHERE tenant_id=:tenantId AND store_id=:storeId AND status IN ('awaiting_payment','confirmed','processing','ready_for_pickup','out_for_delivery')`,
        { replacements: { tenantId, storeId }, type: QueryTypes.SELECT, transaction }
      );
      if (orders[0]?.count) throw Object.assign(new Error("STORE_HAS_ACTIVE_COMMERCE_ORDERS"), { statusCode: 409 });
    }
    const rows = await sequelize.query<{ id: string; status: string }>(
      `UPDATE store.stores SET status=:status,updated_at=now() WHERE id=:storeId AND tenant_id=:tenantId RETURNING id,status`,
      { replacements: { status, storeId, tenantId }, type: QueryTypes.SELECT, transaction }
    );
    return rows[0];
  });
}

export async function assignStoreMember(tenantId: string, storeId: string, userId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string }>(
      `INSERT INTO store.store_memberships (tenant_id, store_id, user_id, status)
       SELECT :tenantId, s.id, :userId, 'active'
         FROM store.stores s
         JOIN tenant.tenant_memberships tm ON tm.tenant_id = s.tenant_id AND tm.user_id = :userId AND tm.status = 'active'
        WHERE s.id = :storeId AND s.tenant_id = :tenantId
       ON CONFLICT (store_id, user_id) DO UPDATE SET status = 'active', updated_at = now()
       RETURNING id`,
      { replacements: { tenantId, storeId, userId }, type: QueryTypes.SELECT, transaction }
    );
    if (!rows.length) throw Object.assign(new Error("STORE_OR_TENANT_MEMBERSHIP_NOT_FOUND"), { statusCode: 404 });
    return rows[0];
  });
}

export async function resolveStoreAccess(tenantId: string, storeId: string, userId: string) {
  return withTenantTransaction(tenantId, async transaction => {
    const rows = await sequelize.query<{ id: string; code: string; name: string }>(
      `SELECT s.id, s.code, s.name
         FROM store.stores s
         JOIN store.store_memberships sm ON sm.store_id = s.id AND sm.tenant_id = s.tenant_id
        WHERE s.id = :storeId AND s.tenant_id = :tenantId
          AND s.status = 'active' AND sm.user_id = :userId AND sm.status = 'active'`,
      { replacements: { tenantId, storeId, userId }, type: QueryTypes.SELECT, transaction }
    );
    return rows[0] ?? null;
  });
}
