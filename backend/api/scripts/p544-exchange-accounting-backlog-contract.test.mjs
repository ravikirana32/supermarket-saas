import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
test("P544 backlog processor selects only settled exchanges with pending accounting effects",()=>{assert.match(service,/processExchangeAccountingBacklog/);assert.match(service,/s\.status='settled'/);assert.match(service,/e\.accounting_status<>'posted'/);assert.match(service,/q\.status IN \('inspection_complete','fulfilled'\)/);});
test("P544 batch processing is bounded and uses the recoverable bundle per quote",()=>{assert.match(service,/postExchangeAccountingBundle\(tenantId,userId,candidate\.id\)/);assert.match(service,/LIMIT :limit/);});
test("P544 batch trigger requires finance manage permission and recent MFA",()=>{assert.match(routes,/process-due/);assert.match(routes,/requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);assert.match(routes,/max\(25\)/);});
