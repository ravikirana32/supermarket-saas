import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const SECRET_KEY=/(?:SECRET|PASSWORD|TOKEN|PRIVATE_KEY|API_KEY)/i;
const PLACEHOLDER=/^(|change[-_ ]?me|replace[-_ ]?me|your[-_ ].*|example.*|<.*>|\$\{\{.*\}\}|\$\{[^}]+\}|test[-_ ].*|ci[-_ ].*)$/i;
export function auditSecurityPosture(root=process.cwd(),files=[".github/workflows/quality-gates.yml","docker-compose.production.yml"]){
 const findings=[];
 for(const relative of files){const file=path.join(root,relative);if(!fs.existsSync(file)){findings.push({code:"SECURITY_CONFIG_FILE_MISSING",file:relative});continue;}
 const content=fs.readFileSync(file,"utf8");
 if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content))findings.push({code:"PRIVATE_KEY_MATERIAL_IN_CONFIG",file:relative});
 if(relative.startsWith(".github/workflows/")&&/^\s*permissions:\s*write-all\s*$/m.test(content))findings.push({code:"WORKFLOW_WRITE_ALL_PERMISSION",file:relative});
 if(relative.startsWith(".github/workflows/")&&/^\s*(?:contents|actions|packages|id-token):\s*write\s*$/m.test(content))findings.push({code:"WORKFLOW_WRITE_PERMISSION_REVIEW_REQUIRED",file:relative});
 if(relative==="docker-compose.production.yml"){
  if(/^\s*privileged:\s*true\s*$/m.test(content))findings.push({code:"PRIVILEGED_CONTAINER_ENABLED",file:relative});
  if(/^\s*network_mode:\s*host\s*$/m.test(content))findings.push({code:"HOST_NETWORK_MODE_ENABLED",file:relative});
  for(const match of content.matchAll(/^\s*image:\s*([^\s#]+)\s*$/gm)){if(/:latest$/i.test(match[1]))findings.push({code:"MUTABLE_IMAGE_TAG",file:relative,image:match[1]});}
 }
 for(const [index,line] of content.split("\n").entries()){
  const assignment=line.match(/^\s*([A-Z0-9_]*(?:SECRET|PASSWORD|TOKEN|PRIVATE_KEY|API_KEY)[A-Z0-9_]*)\s*[:=]\s*["']?([^"'#]+)["']?\s*$/i);
  const value=assignment?.[2]?.trim()??"";
  const approvedEphemeralCiCredential=relative===".github/workflows/quality-gates.yml"&&value==="postgres";
  if(assignment&&!PLACEHOLDER.test(value)&&!approvedEphemeralCiCredential)findings.push({code:"POSSIBLE_INLINE_SECRET",file:relative,line:index+1,key:assignment[1]});
 }
 }
 return {phase:"P243",filesAudited:files.length,findings,valid:findings.length===0};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const r=auditSecurityPosture();console.log(JSON.stringify(r,null,2));if(process.argv.includes("--strict")&&!r.valid)process.exitCode=1;}
