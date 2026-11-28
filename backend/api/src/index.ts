import { createServer } from "node:http";
import app from "./server.js";
import { sequelize } from "./db/index.js";
import { env } from "./config/env.js";

await sequelize.authenticate();
const server=createServer(app);
server.listen(env.API_PORT,()=>console.info("api_started",{port:env.API_PORT,environment:env.NODE_ENV}));

let shuttingDown=false;
async function shutdown(signal:string){
 if(shuttingDown)return;
 shuttingDown=true;
 console.info("api_shutdown_started",{signal});
 server.close(async()=>{
  try{await sequelize.close();process.exitCode=0;}
  catch(error){console.error("api_shutdown_failed",error);process.exitCode=1;}
 });
}
process.once("SIGINT",()=>void shutdown("SIGINT"));
process.once("SIGTERM",()=>void shutdown("SIGTERM"));
