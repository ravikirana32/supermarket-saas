import {runMarketplaceSagaRecovery} from "../src/marketplace/service.js";
import {sequelize} from "../src/db/index.js";
const bounded=(value:string|undefined,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):fallback;};
const pollMs=bounded(process.env.MARKETPLACE_SAGA_RECOVERY_POLL_MS,60000,10000,900000);
const batchSize=bounded(process.env.MARKETPLACE_SAGA_RECOVERY_BATCH_SIZE,25,1,100);
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
let running=true;process.on("SIGINT",()=>{running=false;});process.on("SIGTERM",()=>{running=false;});
try{while(running){try{const result=await runMarketplaceSagaRecovery(batchSize);if(result.examined)process.stdout.write("marketplace_saga_recovery "+JSON.stringify(result)+"\n");}catch(error){process.stderr.write("marketplace_saga_recovery_failed "+String(error).slice(0,200)+"\n");}await sleep(pollMs);}}finally{await sequelize.close();}