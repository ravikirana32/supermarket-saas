import {runMarketplaceSagaRecovery} from "../src/marketplace/service.js";
import {sequelize} from "../src/db/index.js";
const pollMs=Math.min(Math.max(Number(process.env.MARKETPLACE_SAGA_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.MARKETPLACE_SAGA_BATCH_SIZE??25),1),100);
const once=process.argv.includes("--once");let running=true;
process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);
try{do{const result=await runMarketplaceSagaRecovery(batchSize);if(result.examined)process.stdout.write("Marketplace saga recovery: "+JSON.stringify(result)+"\n");if(once)break;await new Promise(resolve=>setTimeout(resolve,pollMs));}while(running);}finally{await sequelize.close();}
