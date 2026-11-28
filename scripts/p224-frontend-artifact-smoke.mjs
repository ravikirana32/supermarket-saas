import fs from "node:fs";
import path from "node:path";
function inspectWebBuild(root, relative, label) {
  const directory=path.join(root,relative), index=path.join(directory,"index.html");
  if(!fs.existsSync(index)) return {label,status:"FAIL",reason:"index.html missing"};
  const html=fs.readFileSync(index,"utf8");
  const refs=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>m[1]).filter(v=>!/^([a-z]+:|#|\/\/)/i.test(v));
  const missing=refs.filter(v=>!fs.existsSync(path.join(directory,v.replace(/^\.\//,"").replace(/^\//,""))));
  return {label,status:missing.length?"FAIL":"PASS",reason:missing.length?"missing assets: "+missing.join(", "):"index and referenced local assets exist",assetReferences:refs.length};
}
export function buildFrontendArtifactReport(root=process.cwd()) {
 const web=[inspectWebBuild(root,"apps/storefront/dist","storefront"),inspectWebBuild(root,"apps/superadmin/dist","superadmin"),inspectWebBuild(root,"apps/pos-desktop/dist/renderer","pos-renderer")];
 const mobileRoot=path.join(root,"apps/customer-mobile/dist-android"), metadata=path.join(mobileRoot,"metadata.json"), bundleRoot=path.join(mobileRoot,"bundles");
 const bundles=fs.existsSync(bundleRoot)?fs.readdirSync(bundleRoot).filter(n=>n.endsWith(".js")):[];
 const mobile={label:"customer-mobile-android",status:fs.existsSync(metadata)&&bundles.length?"PASS":"FAIL",reason:fs.existsSync(metadata)&&bundles.length?"Expo metadata and Android JS bundle exist":"Expo metadata or Android JS bundle missing",bundleCount:bundles.length};
 const applications=[...web,mobile];return{phase:"P224",applications,passed:applications.filter(x=>x.status==="PASS").length,failed:applications.filter(x=>x.status!=="PASS").length};
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){const r=buildFrontendArtifactReport();console.log(JSON.stringify(r,null,2));if(process.argv.includes("--strict")&&r.failed)process.exitCode=1;}
