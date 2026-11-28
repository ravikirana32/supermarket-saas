import assert from "node:assert/strict";

const baseUrl = process.env.P169_API_BASE_URL;
const enabled = process.env.P169_API_ACCEPTANCE === "1" &&
  process.env.P169_API_TARGET === "disposable";
if (!enabled) {
  console.log("SKIP P169 HTTP acceptance: set P169_API_ACCEPTANCE=1 and P169_API_TARGET=disposable");
  process.exit(0);
}
if (!baseUrl) throw new Error("P169_API_BASE_URL is required");
const parsed = new URL(baseUrl);
if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("P169_API_BASE_URL must be HTTP(S)");
if (/(?:prod|production|live)/i.test(parsed.hostname)) throw new Error("P169 refuses production-like API hostnames");

const tokens = {
  noPermission: process.env.P169_TOKEN_NO_PLATFORM_PERMISSION,
  readAllowed: process.env.P169_TOKEN_PLATFORM_READ,
  noMfa: process.env.P169_TOKEN_NO_MFA,
  expiredMfa: process.env.P169_TOKEN_EXPIRED_MFA,
  recentMfaNoPermission: process.env.P169_TOKEN_RECENT_MFA_NO_PERMISSION
};
for (const [name, token] of Object.entries(tokens)) {
  if (!token) throw new Error(`Missing required test token environment variable for ${name}`);
}

async function request(path, { token, method = "GET", body } = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
  return { status: response.status, payload, requestId: response.headers.get("x-request-id") ?? null };
}
const results = [];
async function check(name, path, options, expectedStatus, expectedError) {
  const result = await request(path, options);
  assert.equal(result.status, expectedStatus, `${name}: unexpected HTTP status`);
  if (expectedError) assert.ok(JSON.stringify(result.payload).includes(expectedError), `${name}: expected error code missing`);
  results.push({ name, status: result.status, requestIdPresent: Boolean(result.requestId) });
  console.log(`PASS ${name}: HTTP ${result.status}`);
}

const registry = "/api/platform/evidence-providers/governance";
const sensitive = "/api/platform/evidence-providers/governance/p169_acceptance/sandbox-certification";
await check("missing bearer token is rejected", registry, {}, 401, "UNAUTHENTICATED");
await check("authenticated user without platform permission is denied", registry, { token: tokens.noPermission }, 403, "PLATFORM_PERMISSION_DENIED");
await check("platform read permission succeeds", registry, { token: tokens.readAllowed }, 200);
await check("missing MFA step-up is rejected before mutation", sensitive, {
  token: tokens.noMfa, method: "POST", body: { certificateDigest: "a".repeat(64), checksPassed: true }
}, 403, "MFA_STEP_UP_REQUIRED");
await check("expired MFA step-up is rejected", sensitive, {
  token: tokens.expiredMfa, method: "POST", body: { certificateDigest: "a".repeat(64), checksPassed: true }
}, 403, "MFA_STEP_UP_REQUIRED");
await check("recent MFA without manage permission is denied", sensitive, {
  token: tokens.recentMfaNoPermission, method: "POST", body: { certificateDigest: "a".repeat(64), checksPassed: true }
}, 403, "PLATFORM_PERMISSION_DENIED");

console.log(`P169 authenticated HTTP acceptance: ${results.length}/${results.length} PASS`);
console.log("No bearer tokens, MFA secrets, response bodies or credential values were emitted.");
