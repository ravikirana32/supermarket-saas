import fs from "node:fs";
import { evaluateAuditEvidenceProviderHandoff } from "./p207-audit-integrity-worker-lib.mjs";
const inputPath = process.argv[2];
const input = inputPath ? JSON.parse(fs.readFileSync(inputPath,"utf8")) : {};
const result = evaluateAuditEvidenceProviderHandoff(input);
console.log(JSON.stringify(result,null,2));
process.exitCode = result.status === "BLOCKED" ? 2 : 0;