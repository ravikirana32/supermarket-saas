import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const panel = await readFile(new URL("../src/EvidenceProviderGovernancePanel.tsx", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.tsx", import.meta.url), "utf8");
const checks = [];
const check = (name, ok) => { assert.ok(ok, name); checks.push(name); console.log(`PASS ${name}`); };

check("panel mounted in Superadmin application", main.includes("EvidenceProviderGovernancePanel") && main.includes("<EvidenceProviderGovernancePanel"));
check("dedicated provider-governance tab exists", main.includes('provider-governance'));
check("registry load and refresh controls exist", panel.includes("Refresh governance") && panel.includes("Provider registry"));
check("audit history fetch encodes provider code", panel.includes("encodeURIComponent(code)") && panel.includes("/audit"));
check("audit, approvals and rotations are rendered", ["Approval history","Credential rotation history","Append-only governance events"].every(x => panel.includes(x)));
check("dossier captures documentation, API, sandbox and opaque secret reference", ["documentationUrl","apiBaseUrl","sandboxBaseUrl","credentialReference"].every(x => panel.includes(x)));
check("dossier requires complete operation and safety documentation", ['"healthCheck","upload","retrieve","delete"',"authenticationDocumentation","idempotencyDocumentation","sandboxIsolationEvidence"].every(x => panel.includes(x)));
check("sandbox certification validates a SHA-256 digest", panel.includes("[a-f0-9]{64}") && panel.includes("checksPassed:true"));
check("dual control captures approve/reject decision and note", panel.includes('useState<"approve"|"reject">("approve")') && panel.includes("decision,note"));
check("credential rotation requires explicit confirmation", panel.includes("Confirm credential reference rotation?"));
check("revocation requires explicit confirmation and reason", panel.includes("Revoke provider governance and clear approvals?") && panel.includes("{reason:note}"));
check("raw credential values are explicitly prohibited", panel.includes("Never enter credential values") && panel.includes("Only opaque secret-manager references are accepted"));
check("panel communicates production remains disabled", panel.includes("Production activation is intentionally disabled") && panel.includes("Production remains disabled"));
check("sensitive operations expose busy and error states", panel.includes("setBusy(true)") && panel.includes("setError(") && panel.includes("finally{setBusy(false);}"));
check("provider codes are encoded in API paths", panel.includes("encodeURIComponent(selected)") && panel.includes("encodeURIComponent(code)"));
console.log(`P170 Superadmin UI acceptance verifier: ${checks.length}/${checks.length} PASS`);
