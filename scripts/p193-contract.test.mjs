#!/usr/bin/env node
import assert from "node:assert/strict";
import {parsePnpmLock,satisfiesSimpleRange,auditResolutionPolicy} from "./p193-resolution-policy-lib.mjs";
let n=0;const t=(s,f)=>{f();n++;console.log("PASS",s)};
const fixture=`lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      react:\n        specifier: ^18.3.1\n        version: 18.3.1\n  apps/web:\n    dependencies:\n      react:\n        specifier: ^18.3.1\n        version: 18.3.1\npackages:\n  react@18.3.1:\n    resolution:\n      integrity: sha512-react\n  widget@2.0.0:\n    resolution:\n      integrity: sha512-widget\n    peerDependencies:\n      react: ^18.0.0\n  legacy@1.0.0:\n    resolution: {}\n    peerDependencies:\n      react: ^17.0.0\n`;
const parsed=parsePnpmLock(fixture);
t("caret range accepts same major higher minor",()=>assert.equal(satisfiesSimpleRange("18.3.1","^18.0.0"),"YES"));
t("caret range rejects next major",()=>assert.equal(satisfiesSimpleRange("19.0.0","^18.0.0"),"NO"));
t("caret zero-major range does not cross minor",()=>assert.equal(satisfiesSimpleRange("0.3.0","^0.2.0"),"NO"));
t("tilde range rejects next minor",()=>assert.equal(satisfiesSimpleRange("18.4.0","~18.3.0"),"NO"));
t("exact range checks exact version",()=>assert.equal(satisfiesSimpleRange("1.2.4","1.2.3"),"NO"));
t("unsupported range requests review",()=>assert.equal(satisfiesSimpleRange("1.2.3",">=1"),"UNKNOWN"));
const manifests=[{path:"package.json",name:"root",data:{dependencies:{react:"^18.3.1"}}},{path:"apps/web/package.json",name:"web",data:{dependencies:{react:"^18.3.1"}}}];
const policy={integrityPolicy:{registryPackagesRequireIntegrity:true},peerPolicy:{},resolutionPolicy:{},transitivePolicy:{}};
const audit=auditResolutionPolicy({parsed,manifests,policy});
t("compatible peer dependency does not block",()=>assert.ok(!audit.findings.some(x=>x.code==="PEER_DEPENDENCY_INCOMPATIBLE"&&x.package==="widget@2.0.0")));
t("incompatible peer dependency blocks",()=>assert.ok(audit.findings.some(x=>x.code==="PEER_DEPENDENCY_INCOMPATIBLE"&&x.package==="legacy@1.0.0"&&x.severity==="BLOCK")));
t("missing registry integrity is flagged",()=>assert.ok(audit.findings.some(x=>x.code==="REGISTRY_INTEGRITY_MISSING"&&x.package==="legacy@1.0.0")));
t("transitive-only packages are inventoried",()=>assert.ok(audit.inventory.transitiveOnlyPackageNames.includes("widget")));
t("direct dependency missing importer resolution blocks",()=>{const a=auditResolutionPolicy({parsed:parsePnpmLock("lockfileVersion: '9.0'\nimporters:\n  .:\npackages:\n"),manifests,policy});assert.ok(a.findings.some(x=>x.code==="DIRECT_DEPENDENCY_UNRESOLVED"))});
t("unsupported peer range requests review",()=>{const p=parsePnpmLock(`lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      react:
        specifier: ^18.3.1
        version: 18.3.1
packages:
  react@18.3.1:
    resolution:
      integrity: sha512-x
  plugin@1.0.0:
    resolution:
      integrity: sha512-y
    peerDependencies:
      react: >=18
`);const a=auditResolutionPolicy({parsed:p,manifests:[manifests[0]],policy});assert.equal(a.status,"REVIEW_REQUIRED")});
console.log(`P193 contract tests: ${n}/12 PASS`);
