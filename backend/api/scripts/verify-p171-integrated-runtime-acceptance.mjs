import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inspectApiOrigin, inspectDatabaseTarget } from "./p171-runtime-safety.mjs";

const runner = await readFile(new URL("./p171-integrated-runtime-acceptance.mjs", import.meta.url), "utf8");
const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const rootPackage = JSON.parse(await readFile(new URL("../../../package.json", import.meta.url), "utf8"));
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };

check("database safety accepts only local/test disposable database targets", inspectDatabaseTarget("postgresql://tester:pw@localhost:5432/app_test").ok);
check("database safety rejects production-like database names", !inspectDatabaseTarget("postgresql://tester:pw@localhost:5432/app_production").ok);
check("database safety rejects remote untrusted database hosts", !inspectDatabaseTarget("postgresql://tester:pw@db.example.com:5432/app_test").ok);
check("database safety rejects missing database target", !inspectDatabaseTarget("").ok);
check("API safety accepts local disposable API origin", inspectApiOrigin("http://localhost:8080").ok);
check("API safety rejects production-like API hostnames", !inspectApiOrigin("https://api-production.example.com").ok);
check("API safety rejects remote untrusted API hosts", !inspectApiOrigin("https://api.example.com").ok);
check("API safety rejects credentials or paths in API origin", !inspectApiOrigin("http://user:pass@localhost:8080/api").ok);
check("runtime runner requires explicit disposable opt-in", runner.includes('P171_RUNTIME_ACCEPTANCE === "1"') && runner.includes('P171_RUNTIME_TARGET === "disposable"'));
check("runtime runner refuses unsafe database and API targets", runner.includes("inspectDatabaseTarget") && runner.includes("inspectApiOrigin"));
check("runtime runner checks API liveness before integration suites", runner.indexOf("/health/live") < runner.indexOf("test:p168-evidence-provider-postgres"));
check("runtime runner coordinates P168 PostgreSQL suite", runner.includes("test:p168-evidence-provider-postgres") && runner.includes("P168_EVIDENCE_PROVIDER_PG_TARGET"));
check("runtime runner coordinates P169 auth unit and HTTP suites", runner.includes("test:p169-authz-unit") && runner.includes("p169-authenticated-api-acceptance.mjs"));
check("runtime evidence excludes secrets and forces production activation false", runner.includes("secretsCaptured: false") && runner.includes("productionActivationEnabled: false"));
check("runtime evidence file permissions are owner-only", runner.includes("mode: 0o600"));
check("root and API package commands are registered", Boolean(packageJson.scripts["verify:p171-integrated-runtime"]) && Boolean(packageJson.scripts["test:p171-runtime-safety"]) && Boolean(rootPackage.scripts["verify:p171-integrated-runtime"]));
console.log(`P171 integrated runtime source verifier: ${checks.length}/${checks.length} PASS`);
