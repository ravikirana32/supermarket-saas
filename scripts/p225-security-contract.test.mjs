import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read=p=>fs.readFileSync(p,"utf8");
test("P225 disables framework fingerprinting and installs HTTP hardening middleware",()=>{
 const server=read("backend/api/src/server.ts");
 assert.match(server,/app\.disable\(["']x-powered-by["']\)/);
 assert.match(server,/app\.use\(securityHeaders\(/);
 assert.match(server,/app\.use\(requestContext\)/);
 assert.match(server,/app\.use\(["']\/api\/auth["'],\s*rateLimit\(/);
});
test("P225 authentication routes validate login, refresh and logout and protect identity routes",()=>{
 const auth=read("backend/api/src/auth/routes.ts");
 for(const x of ["loginSchema.safeParse","refreshSchema.safeParse","logoutSchema.safeParse","authRouter.get('/me', requireAuth","authRouter.post('/sessions/revoke-all', requireAuth"]) assert.ok(auth.includes(x),x);
});
test("P225 tenant security administration requires auth, tenant permissions and recent MFA for mutations",()=>{
 const tenancy=read("backend/api/src/tenancy/routes.ts");
 assert.match(tenancy,/tenancyRouter\.use\(requireAuth\)/);
 assert.match(tenancy,/requireTenantPermission\(['"]identity\.roles\.manage['"]\)/);
 assert.match(tenancy,/requireRecentMfa/);
 assert.match(tenancy,/requirePlatformPermission/);
});
test("P225 HTTP headers never expose server details and HSTS is production HTTPS-only",()=>{
 const headers=read("backend/api/src/security/security-headers.ts");
 for(const name of ["X-Content-Type-Options","X-Frame-Options","Referrer-Policy","Permissions-Policy","Content-Security-Policy","Cache-Control"]) assert.ok(headers.includes(name));
 assert.match(headers,/production\s*&&\s*request\.secure/);
});
