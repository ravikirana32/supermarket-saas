import { env } from "../src/config/env.js";
import { sequelize } from "../src/db/index.js";
import { runPlatformEInvoiceAutomation, type PlatformEInvoiceAdapter } from "../src/platform/platform-einvoice-service.js";
const pollMs=Math.min(Math.max(Number(process.env.PLATFORM_EINVOICE_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.PLATFORM_EINVOICE_BATCH_SIZE??20),1),100);
const adapters=env.PLATFORM_EINVOICE_ADAPTERS_JSON?JSON.parse(env.PLATFORM_EINVOICE_ADAPTERS_JSON) as Record<string,PlatformEInvoiceAdapter>:{};
const once=process.argv.includes("--once");let running=true;
process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);
try{do{const result=await runPlatformEInvoiceAutomation(adapters,batchSize);if(result.claimedSubmissions||result.claimedCancellations)process.stdout.write("Platform e-invoice worker "+JSON.stringify(result)+"\n");if(once)break;await new Promise(resolve=>setTimeout(resolve,pollMs));}while(running);}
finally{await sequelize.close();}
