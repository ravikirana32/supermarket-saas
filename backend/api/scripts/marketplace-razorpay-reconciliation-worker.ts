import {runMarketplaceRazorpayReconciliation} from "../src/marketplace/razorpay-reconciliation-service.js";
import {sequelize} from "../src/db/index.js";
const pollMs=Math.min(Math.max(Number(process.env.MARKETPLACE_RAZORPAY_RECONCILIATION_POLL_MS??30000),5000),300000);
const batchSize=Math.min(Math.max(Number(process.env.MARKETPLACE_RAZORPAY_RECONCILIATION_BATCH_SIZE??25),1),100);
const minAgeSeconds=Math.min(Math.max(Number(process.env.MARKETPLACE_RAZORPAY_RECONCILIATION_MIN_AGE_SECONDS??120),30),3600);
const once=process.argv.includes("--once");let running=true;
process.on("SIGINT",()=>running=false);process.on("SIGTERM",()=>running=false);
try{do{const result=await runMarketplaceRazorpayReconciliation(batchSize,minAgeSeconds);if(result.examined||result.sellerReserveReleases?.examined)process.stdout.write("Marketplace Razorpay reconciliation: "+JSON.stringify(result)+"\n");if(once)break;await new Promise(resolve=>setTimeout(resolve,pollMs));}while(running);}finally{await sequelize.close();}
