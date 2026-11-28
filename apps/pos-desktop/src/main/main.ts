import { app,BrowserWindow,ipcMain,safeStorage } from "electron";
import { randomUUID } from "node:crypto";
import { readFile,writeFile,mkdir,appendFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const execFileAsync=promisify(execFile);
const credentialFile=()=>path.join(app.getPath("userData"),"terminal-credential.bin");
const hardwareConfigFile=()=>path.join(app.getPath("userData"),"hardware-devices.json");
const syncJournalFile=()=>path.join(app.getPath("userData"),"offline-sync-events.jsonl");
const allowedDeviceTypes=new Set(["barcode_scanner","receipt_printer","cash_drawer","weighing_scale","payment_terminal"]);
type HardwareDevice={id:string;type:string;name:string;connection:"usb"|"serial"|"network"|"keyboard_wedge"|"os_printer";enabled:boolean;provider?:string;config?:Record<string,string>};
async function readHardwareConfig():Promise<HardwareDevice[]>{
 try{const data=JSON.parse(await readFile(hardwareConfigFile(),"utf8"));return Array.isArray(data)?data:[];}catch{return [];}
}
async function saveHardwareConfig(devices:HardwareDevice[]){
 const file=hardwareConfigFile();await mkdir(path.dirname(file),{recursive:true});
 await writeFile(file,JSON.stringify(devices,null,2),{mode:0o600});
}
async function discoverHardware(){
 const platform=process.platform;
 const commands:Record<string,{command:string;args:string[]}> = {
  linux:{command:"lsusb",args:[]},
  darwin:{command:"system_profiler",args:["SPUSBDataType","-detailLevel","mini"]},
  win32:{command:"powershell.exe",args:["-NoProfile","-NonInteractive","-Command","Get-PnpDevice -PresentOnly | Select-Object Class,FriendlyName,InstanceId | ConvertTo-Json -Compress"]}
 };
 const spec=commands[platform];if(!spec)return {platform,available:false,devices:[],message:"Hardware discovery is not supported on this platform."};
 try{
  const result=await execFileAsync(spec.command,spec.args,{timeout:8000,maxBuffer:1024*1024,windowsHide:true});
  return {platform,available:true,raw:result.stdout.slice(0,50000)};
 }catch(error:any){
  return {platform,available:false,devices:[],message:error?.code==="ENOENT"?"The platform USB discovery utility is not installed.":"Device discovery failed or timed out."};
 }
}
async function printReceipt(input:unknown){
 if(!input||typeof input!=="object")throw new Error("INVALID_PRINT_JOB");
 const data=input as {title?:unknown;lines?:unknown;footer?:unknown};
 if(typeof data.title!=="string"||data.title.length>120||!Array.isArray(data.lines)||data.lines.length>100)throw new Error("INVALID_PRINT_JOB");
 const escapeHtml=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
 const lines=data.lines.map((line:any)=>`<tr><td>${escapeHtml(line?.name)}</td><td>${escapeHtml(line?.quantity)}</td><td>${escapeHtml(line?.amount)}</td></tr>`).join("");
 const html=`<!doctype html><html><head><meta charset="utf-8"><style>body{font:12px monospace;width:280px;margin:8px}h2{text-align:center}table{width:100%;border-collapse:collapse}td{padding:4px 0;border-bottom:1px dashed #999}td:last-child{text-align:right}.foot{text-align:center;margin-top:16px}</style></head><body><h2>${escapeHtml(data.title)}</h2><table>${lines}</table><div class="foot">${escapeHtml(data.footer??"Thank you")}</div></body></html>`;
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 await win.loadURL("data:text/html;charset=utf-8,"+encodeURIComponent(html));
 return await new Promise((resolve,reject)=>win.webContents.print({silent:false,printBackground:true},(success,failureReason)=>{win.close();success?resolve({printed:true}):reject(new Error(failureReason||"PRINT_FAILED"));}));
}
const deviceIdFile=()=>path.join(app.getPath("userData"),"device-id");
async function getDeviceId(){
 const file=deviceIdFile();
 try{return (await readFile(file,"utf8")).trim();}
 catch{const id=randomUUID();await mkdir(path.dirname(file),{recursive:true});await writeFile(file,id,{mode:0o600});return id;}
}
function assertTrustedSender(event:Electron.IpcMainInvokeEvent){
 const url=event.senderFrame?.url??"";
 const trusted=app.isPackaged?url.startsWith("file://"):url.startsWith("http://127.0.0.1:5173/");
 if(!trusted)throw new Error("UNTRUSTED_IPC_SENDER");
}
async function createWindow(){
 const win=new BrowserWindow({width:1280,height:820,minWidth:900,minHeight:620,
  webPreferences:{preload:path.join(import.meta.dirname,"../preload.cjs"),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 if(app.isPackaged) await win.loadFile(path.join(import.meta.dirname,"../renderer/index.html"));
 else await win.loadURL("http://127.0.0.1:5173");
}
ipcMain.handle("hardware:discover",async(event)=>{assertTrustedSender(event);return discoverHardware();});
ipcMain.handle("hardware:list",async(event)=>{assertTrustedSender(event);return readHardwareConfig();});
ipcMain.handle("hardware:save",async(event,input:unknown)=>{
 assertTrustedSender(event);
 if(!Array.isArray(input)||input.length>100)throw new Error("INVALID_HARDWARE_CONFIG");
 const devices=input as HardwareDevice[];
 const ids=new Set<string>();
 for(const d of devices){
  if(!d||typeof d!=="object")throw new Error("INVALID_HARDWARE_DEVICE");
  if(typeof d.id==="string"){
   if(ids.has(d.id))throw new Error("DUPLICATE_HARDWARE_DEVICE_ID");
   ids.add(d.id);
  }
  if(JSON.stringify(d).length>4096)throw new Error("HARDWARE_DEVICE_CONFIG_TOO_LARGE");
  if(typeof d.id!=="string"||d.id.length>100||!allowedDeviceTypes.has(d.type)||typeof d.name!=="string"||d.name.length>120||
   !["usb","serial","network","keyboard_wedge","os_printer"].includes(d.connection)||typeof d.enabled!=="boolean")throw new Error("INVALID_HARDWARE_DEVICE");
 }
 await saveHardwareConfig(devices);return {saved:true,count:devices.length};
});
ipcMain.handle("hardware:print-receipt",async(event,input:unknown)=>{assertTrustedSender(event);return printReceipt(input);});
ipcMain.handle("pos:runtime-info",async(event)=>{assertTrustedSender(event);return ({appVersion:app.getVersion(),platform:process.platform,secureStorageAvailable:safeStorage.isEncryptionAvailable(),deviceFingerprint:await getDeviceId()});});
ipcMain.handle("pos:credential:save",async(event,credential:unknown)=>{
 assertTrustedSender(event);
 if(typeof credential!=="string" || credential.length<20 || credential.length>2048) throw new Error("INVALID_TERMINAL_CREDENTIAL");
 if(!safeStorage.isEncryptionAvailable()) throw new Error("SECURE_STORAGE_UNAVAILABLE");
 const file=credentialFile(); await mkdir(path.dirname(file),{recursive:true});
 await writeFile(file,safeStorage.encryptString(credential),{mode:0o600});
 return {saved:true};
});
ipcMain.handle("pos:credential:read",async(event)=>{
 assertTrustedSender(event);
 try{if(!safeStorage.isEncryptionAvailable())return null;const data=await readFile(credentialFile());return safeStorage.decryptString(data);}
 catch{return null;}
});
ipcMain.handle("pos:credential:clear",async(event)=>{assertTrustedSender(event);try{const {unlink}=await import("node:fs/promises");await unlink(credentialFile());}catch{} return {cleared:true};});
app.whenReady().then(createWindow);
app.on("window-all-closed",()=>{if(process.platform!=="darwin")app.quit();});
app.on("activate",()=>{if(BrowserWindow.getAllWindows().length===0)void createWindow();});


type OfflineEvent={eventId:string;sequence:number;eventType:string;schemaVersion:number;occurredAt:string;payload:Record<string,unknown>};
let syncJournalTail:Promise<unknown>=Promise.resolve();
function serializeSyncJournal<T>(work:()=>Promise<T>):Promise<T>{
 const next=syncJournalTail.then(work,work);
 syncJournalTail=next.then(()=>undefined,()=>undefined);
 return next;
}
async function readSyncJournal(){
 try{return (await readFile(syncJournalFile(),"utf8")).split("\n").filter(Boolean).map(line=>JSON.parse(line));}
 catch(error:any){if(error?.code==="ENOENT")return [];throw new Error("OFFLINE_SYNC_JOURNAL_CORRUPT_OR_UNREADABLE");}
}
ipcMain.handle("sync:enqueue",async(event,input:unknown)=>serializeSyncJournal(async()=>{
 assertTrustedSender(event);
 if(!input||typeof input!=="object")throw new Error("INVALID_SYNC_EVENT");
 const x=input as Record<string,unknown>;
 if(typeof x.eventType!=="string"||x.eventType.length<3||x.eventType.length>80||
    !x.payload||typeof x.payload!=="object"||Array.isArray(x.payload))throw new Error("INVALID_SYNC_EVENT");
 const journal=await readSyncJournal();
 const sequence=journal.filter((r:any)=>r.kind==="event").reduce((m:number,r:any)=>Math.max(m,Number(r.event.sequence)||0),0)+1;
 const record:OfflineEvent={eventId:randomUUID(),sequence,eventType:x.eventType,schemaVersion:1,
  occurredAt:new Date().toISOString(),payload:x.payload as Record<string,unknown>};
 await mkdir(path.dirname(syncJournalFile()),{recursive:true});
 await appendFile(syncJournalFile(),JSON.stringify({kind:"event",event:record})+"\n",{mode:0o600});
 return record;
}));
ipcMain.handle("sync:list-pending",async(event)=>{
 assertTrustedSender(event);
 await syncJournalTail;
 const rows=await readSyncJournal();
 const acked=new Set(rows.filter((r:any)=>r.kind==="ack").map((r:any)=>r.eventId));
 return rows.filter((r:any)=>r.kind==="event"&&!acked.has(r.event.eventId)).map((r:any)=>r.event);
});
ipcMain.handle("sync:ack",async(event,input:unknown)=>serializeSyncJournal(async()=>{
 assertTrustedSender(event);
 if(!Array.isArray(input)||input.length>100||input.some(x=>typeof x!=="string"||x.length>64))throw new Error("INVALID_SYNC_ACK");
 await mkdir(path.dirname(syncJournalFile()),{recursive:true});
 for(const eventId of input as string[])await appendFile(syncJournalFile(),JSON.stringify({kind:"ack",eventId,at:new Date().toISOString()})+"\n",{mode:0o600});
 return {acknowledged:(input as string[]).length};
}));
ipcMain.handle("sync:summary",async(event)=>{
 assertTrustedSender(event);
 await syncJournalTail;
 const rows=await readSyncJournal(),acked=new Set(rows.filter((r:any)=>r.kind==="ack").map((r:any)=>r.eventId));
 const pending=rows.filter((r:any)=>r.kind==="event"&&!acked.has(r.event.eventId));
 return {pending:pending.length,lastSequence:rows.filter((r:any)=>r.kind==="event").reduce((m:number,r:any)=>Math.max(m,Number(r.event.sequence)||0),0)};
});
