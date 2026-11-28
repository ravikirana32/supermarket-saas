import fs from "node:fs";
import {validateDeploymentConfig} from "./p229-deployment-preflight.mjs";
const report=validateDeploymentConfig();
if(!report.valid){console.error(JSON.stringify(report.errors,null,2));process.exit(1);}
const manifest={schemaVersion:1,phase:"P229",commit:process.env.GITHUB_SHA??"local",environment:process.env.DEPLOYMENT_ENVIRONMENT,createdAt:new Date().toISOString(),images:report.imageDigests,publicBaseUrl:process.env.PUBLIC_BASE_URL,hosts:{storefront:process.env.STOREFRONT_HOST,admin:process.env.ADMIN_HOST,api:process.env.API_HOST},aiFeaturesEnabled:false,metricsEnabled:process.env.METRICS_ENABLED==="true"};
const output=process.env.P229_MANIFEST_PATH??"deployment-manifest.p229.json";
fs.writeFileSync(output,JSON.stringify(manifest,null,2)+"\n",{mode:0o600});
console.log(JSON.stringify({written:output,environment:manifest.environment,images:manifest.images}));
