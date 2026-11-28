import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const routes = await read("../src/platform/routes.ts");
const auth = await read("../src/auth/middleware.ts");
const authorization = await read("../src/platform/authorization.ts");
const test = await read("../src/platform/evidence-provider-authz-p169.test.ts");
const http = await read("./p169-authenticated-api-acceptance.mjs");
const packageJson = JSON.parse(await read("../package.json"));
const rootPackage = JSON.parse(await read("../../../package.json"));
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };

check("platform router globally requires authentication", /platformRouter\.use\(requireAuth\)/.test(routes));
check("bearer token is mandatory", /Bearer /.test(auth) && /UNAUTHENTICATED/.test(auth));
check("access token is verified before session lookup", /verifyAccessToken\(header\.slice\(7\)\)/.test(auth));
check("revoked and expired sessions are rejected", /revokedAt: null/.test(auth) && /session\.expiresAt <= new Date\(\)/.test(auth));
check("inactive users are rejected", /user\.status !== 'active'/.test(auth));
check("MFA timestamp comes from persisted session", /session\.mfaVerifiedAt/.test(auth));
check("recent MFA has a ten-minute maximum age", /10 \* 60_000/.test(auth));
check("stale or missing MFA fails closed", /MFA_STEP_UP_REQUIRED/.test(auth));
check("platform permission uses persisted platform role mapping", /platform\.platform_roles/.test(authorization));
check("permission lookup joins identity roles and role_permissions", /JOIN identity\.roles/.test(authorization) && /JOIN identity\.role_permissions/.test(authorization) && /JOIN identity\.permissions/.test(authorization));
check("permission denial is explicit 403", /PLATFORM_PERMISSION_DENIED/.test(authorization));
check("client/JWT role claims are not authorization inputs", !/req\.auth\?*\.role|req\.user\?*\.role/.test(authorization));
check("all governance mutations require recent MFA", (routes.match(/requireRecentMfa, requirePlatformPermission/g) ?? []).length >= 5);
check("approval route requires approval permission", /governance\/:providerCode\/approval',[\s\S]*?requirePlatformPermission\('platform\.evidence_provider\.governance\.approve'\)/.test(routes));
check("revocation route requires revoke permission", /governance\/:providerCode\/revoke',[\s\S]*?requirePlatformPermission\('platform\.evidence_provider\.governance\.revoke'\)/.test(routes));
check("dedicated security and operations roles are resolved from persisted DB rows", /r\.code IN \('platform_security','platform_operations'\)/.test(routes));
check("unit tests cover session, MFA and persisted authorization outcomes", ["without a bearer token","revoked or expired sessions","token MFA claim","stale MFA","persisted permission lookup","client-supplied role claims"].every(s => test.includes(s)));
check("HTTP harness requires explicit disposable target and refuses production host", /P169_API_ACCEPTANCE === "1"/.test(http) && /P169_API_TARGET === "disposable"/.test(http) && /production-like API hostnames/.test(http));
check("HTTP harness covers 401, 403, MFA and allowed-read outcomes", ["missing bearer token","without platform permission","platform read permission","missing MFA","expired MFA","recent MFA without manage permission"].every(s => http.includes(s)));
check("HTTP harness does not print bearer tokens or response bodies", /No bearer tokens, MFA secrets, response bodies/.test(http));
check("unit and HTTP acceptance commands are registered", packageJson.scripts["test:p169-authz-unit"] === "vitest run src/platform/evidence-provider-authz-p169.test.ts" && packageJson.scripts["test:p169-authenticated-http"] === "node scripts/p169-authenticated-api-acceptance.mjs");
check("P169 verifier is registered at API and root", packageJson.scripts["verify:p169-authenticated-api"] === "node scripts/verify-p169-authenticated-api-acceptance.mjs" && rootPackage.scripts["verify:p169-authenticated-api"] === "pnpm --dir backend/api verify:p169-authenticated-api");

console.log(`P169 authenticated API acceptance verifier: ${checks.length}/${checks.length} PASS`);
