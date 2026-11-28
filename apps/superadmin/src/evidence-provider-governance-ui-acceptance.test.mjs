import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const panel = await readFile(new URL("./EvidenceProviderGovernancePanel.tsx", import.meta.url), "utf8");
const main = await readFile(new URL("./main.tsx", import.meta.url), "utf8");

test("Provider Governance panel is mounted as a dedicated Superadmin tab", () => {
  assert.match(main, /EvidenceProviderGovernancePanel/);
  assert.match(main, /provider-governance/);
  assert.match(main, /<EvidenceProviderGovernancePanel/);
});

test("registry and audit history use authenticated request helper and encode provider codes", () => {
  assert.match(panel, /request\("\/platform\/evidence-providers\/governance"\)/);
  assert.match(panel, /\/\$\{encodeURIComponent\(code\)\}\/audit/);
  assert.match(panel, /Approval history/);
  assert.match(panel, /Credential rotation history/);
  assert.match(panel, /Append-only governance events/);
});

test("dossier form submits opaque secret reference and complete provider dossier", () => {
  assert.match(panel, /credentialReference/);
  assert.match(panel, /secret:\/\//);
  assert.match(panel, /operations:\["healthCheck","upload","retrieve","delete"\]/);
  assert.match(panel, /authenticationDocumentation/);
  assert.match(panel, /idempotencyDocumentation/);
  assert.match(panel, /sandboxIsolationEvidence/);
  assert.match(panel, /Submit dossier \(MFA\)/);
});

test("sandbox certification requires selected provider and SHA-256 digest", () => {
  assert.match(panel, /\^\[a-f0-9\]\{64\}\$/);
  assert.match(panel, /checksPassed:true/);
  assert.match(panel, /Record certificate for selected provider/);
});

test("dual control approval and rejection send explicit decisions and notes", () => {
  assert.match(panel, /useState<"approve"\|"reject">/);
  assert.match(panel, /decision,note/);
  assert.match(panel, /Record decision \(MFA\)/);
});

test("credential rotation and revocation require explicit user confirmation", () => {
  assert.match(panel, /window\.confirm\("Confirm credential reference rotation\?/);
  assert.match(panel, /window\.confirm\("Revoke provider governance and clear approvals\?/);
  assert.match(panel, /approvals will be invalidated/);
});

test("raw credential values are not collected or rendered", () => {
  assert.match(panel, /Never enter credential values/);
  assert.match(panel, /Only opaque secret-manager references are accepted/);
  assert.doesNotMatch(panel, /type=["']password["']/i);
  assert.doesNotMatch(panel, /credentialValue|rawSecret|secretValue/);
});

test("panel communicates recent-MFA and production-disabled safeguards", () => {
  assert.match(panel, /recent-MFA step-up/);
  assert.match(panel, /Production activation is intentionally disabled/);
  assert.match(panel, /Production remains disabled/);
});

test("busy state disables sensitive actions and errors are surfaced", () => {
  assert.match(panel, /disabled=\{busy\|\|!selected/);
  assert.match(panel, /setError\(/);
  assert.match(panel, /setNotice\(/);
  assert.match(panel, /finally\{setBusy\(false\);?\}/);
});
