import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { createAuditIntegrityP212Repository } from "./audit-integrity-p212-repository.mjs";
const repository = createAuditIntegrityP212Repository({ db: sequelize, queryTypes: { SELECT: QueryTypes.SELECT } });
export function createProviderOperationExecutor({ tenantId, providerCode, actorId, endpoint } = {}) {
  if (!tenantId || !providerCode || !actorId || typeof endpoint !== "string") throw new Error("P214_PROVIDER_OPERATION_CONTEXT_REQUIRED");
  let endpointOrigin; try { endpointOrigin = new URL(endpoint).origin; } catch { throw new Error("P214_PROVIDER_ENDPOINT_INVALID"); }
  return (action, operation) => repository.executeProviderOperation({ tenantId, providerCode, actorId, action, endpointOrigin }, operation);
}
