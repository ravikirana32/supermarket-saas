import fs from "node:fs";
import path from "node:path";

export function validateDeploymentConfig(env=process.env,root=process.cwd()){
 const errors=[],warnings=[];
 const required=["DEPLOYMENT_ENVIRONMENT","API_IMAGE","STOREFRONT_IMAGE","SUPERADMIN_IMAGE","DATABASE_URL","REDIS_URL","JWT_ACCESS_SECRET","JWT_REFRESH_SECRET","CORS_ORIGIN","PUBLIC_BASE_URL","STOREFRONT_HOST","ADMIN_HOST","API_HOST","TLS_CERT_DIR"];
 for(const key of required)if(!env[key])errors.push(`Missing required setting: ${key}`);
 if(!["staging","production"].includes(env.DEPLOYMENT_ENVIRONMENT))errors.push("DEPLOYMENT_ENVIRONMENT must be staging or production");
 for(const key of ["API_IMAGE","STOREFRONT_IMAGE","SUPERADMIN_IMAGE"])if(env[key]&&!/@sha256:[a-f0-9]{64}$/i.test(env[key]))errors.push(`${key} must use an immutable @sha256 digest`);
 let db;
 try{db=new URL(env.DATABASE_URL);if(!["postgres:","postgresql:"].includes(db.protocol))errors.push("DATABASE_URL must use PostgreSQL");if(env.DEPLOYMENT_ENVIRONMENT==="production"&&["localhost","127.0.0.1","::1"].includes(db.hostname))errors.push("Production DATABASE_URL cannot point to loopback");if(env.DEPLOYMENT_ENVIRONMENT==="production"&&!["require","verify-ca","verify-full"].includes(db.searchParams.get("sslmode")))errors.push("Production DATABASE_URL must enforce TLS with sslmode=require, verify-ca or verify-full");}catch{errors.push("DATABASE_URL is invalid");}
 try{const redis=new URL(env.REDIS_URL);if(!["redis:","rediss:"].includes(redis.protocol))errors.push("REDIS_URL must use redis:// or rediss://");if(env.DEPLOYMENT_ENVIRONMENT==="production"&&redis.protocol!=="rediss:")errors.push("Production REDIS_URL must use TLS (rediss://)");}catch{errors.push("REDIS_URL is invalid");}
 for(const key of ["JWT_ACCESS_SECRET","JWT_REFRESH_SECRET"])if(env[key]&&env[key].length<32)errors.push(`${key} must be at least 32 characters`);
 if(env.JWT_ACCESS_SECRET&&env.JWT_REFRESH_SECRET&&env.JWT_ACCESS_SECRET===env.JWT_REFRESH_SECRET)errors.push("JWT access and refresh secrets must differ");
 try{const u=new URL(env.PUBLIC_BASE_URL);if(u.protocol!=="https:")errors.push("PUBLIC_BASE_URL must use HTTPS");}catch{errors.push("PUBLIC_BASE_URL is invalid");}
 const origins=(env.CORS_ORIGIN??"").split(",").map(x=>x.trim()).filter(Boolean);
 if(!origins.length||origins.some(x=>{try{return new URL(x).protocol!=="https:";}catch{return true;}}))errors.push("Every CORS_ORIGIN must be a valid HTTPS origin");
 if(env.AI_FEATURES_ENABLED!=="false")errors.push("AI_FEATURES_ENABLED must remain false for this release");
 if(env.METRICS_ENABLED==="true"&&(!env.METRICS_BEARER_TOKEN||env.METRICS_BEARER_TOKEN.length<32))errors.push("Enabled metrics require a 32+ character bearer token");
 if(env.TLS_CERT_DIR&&!path.isAbsolute(env.TLS_CERT_DIR))errors.push("TLS_CERT_DIR must be an absolute path");
 if(env.DEPLOYMENT_ENVIRONMENT==="production"&&env.PAYMENT_ADAPTER_SECRET&&env.PAYMENT_ADAPTER_SECRET.length<32)errors.push("PAYMENT_ADAPTER_SECRET must be at least 32 characters");
 if(!fs.existsSync(path.join(root,"docker-compose.production.yml")))errors.push("Production compose manifest missing");
 if(!fs.existsSync(path.join(root,"infrastructure/nginx/production.conf.template")))errors.push("Production NGINX template missing");
 if(env.DEPLOYMENT_ENVIRONMENT==="production")warnings.push("Production promotion requires protected GitHub Environment approval and independent operational sign-off.");
 return {phase:"P229",valid:errors.length===0,errors,warnings,imageDigests:Object.fromEntries(["API_IMAGE","STOREFRONT_IMAGE","SUPERADMIN_IMAGE"].map(k=>[k,env[k]?.split("@sha256:")[1]??null]))};
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){const r=validateDeploymentConfig();console.log(JSON.stringify(r,null,2));if(process.argv.includes("--strict")&&!r.valid)process.exitCode=1;}
