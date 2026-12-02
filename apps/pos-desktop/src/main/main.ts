import { app,BrowserWindow,dialog,ipcMain,safeStorage } from "electron";
import { randomUUID } from "node:crypto";
import { readFile,writeFile,mkdir,open,rename,stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { createConnection,isIP } from "node:net";
import { promisify } from "node:util";
import path from "node:path";

const execFileAsync=promisify(execFile);
const credentialFile=()=>path.join(app.getPath("userData"),"terminal-credential.bin");
const hardwareConfigFile=()=>path.join(app.getPath("userData"),"hardware-devices.json");
const syncJournalFile=()=>path.join(app.getPath("userData"),"offline-sync-events.jsonl");
const offlineSnapshotFile=()=>path.join(app.getPath("userData"),"offline-catalogue-snapshot.bin");
const MAX_SYNC_JOURNAL_BYTES=25*1024*1024;
const MAX_PENDING_SYNC_EVENTS=10000;
const MAX_OFFLINE_SNAPSHOT_BYTES=4*1024*1024;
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

async function exportReceiptPdf(input:unknown){
 if(!input||typeof input!=="object")throw new Error("INVALID_RECEIPT_EXPORT");
 const data=input as any,bill=data.bill,lines=data.lines,tenders=data.tenders;
 if(!bill||typeof bill.bill_number!=="string"||!Array.isArray(lines)||lines.length>100||!Array.isArray(tenders)||tenders.length>20)throw new Error("INVALID_RECEIPT_EXPORT");
 const escape=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
 const money=(v:unknown)=>{const n=BigInt(String(v??"0"));return (n/100n).toString()+"."+(n%100n).toString().padStart(2,"0");};
 const rows=lines.map((line:any)=>"<tr><td>"+escape(line.product_name)+"</td><td>"+escape(line.sku)+"</td><td>"+escape(line.quantity)+"</td><td>"+money(line.taxable_minor)+"</td><td>"+money(line.cgst_minor)+"</td><td>"+money(line.sgst_minor)+"</td><td>"+money(line.igst_minor)+"</td><td>"+money(line.cess_minor)+"</td><td>"+money(line.total_minor)+"</td></tr>").join("");
 const tenderRows=tenders.map((t:any)=>"<tr><td>"+escape(t.method)+"</td><td>"+escape(t.provider_code??"")+"</td><td>"+escape(t.status)+"</td><td>"+money(t.amount_minor)+"</td></tr>").join("");
 const taxTotal=(key:string)=>lines.reduce((sum:bigint,line:any)=>sum+BigInt(String(line[key]??"0")),0n);
 const address=[bill.line1,bill.line2,bill.city,bill.state_code,bill.postal_code].filter(Boolean).map(escape).join(", ");
 const html=["<!doctype html><html><head><meta charset=\"utf-8\"><style>body{font:11px Arial,sans-serif;color:#111;margin:28px}h1{font-size:20px;margin:0 0 6px}h2{font-size:13px;margin:18px 0 6px}.grid{display:flex;justify-content:space-between;gap:20px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{padding:6px 5px;border-bottom:1px solid #ddd;text-align:left}th{background:#f1f1f1}.summary{margin-left:auto;width:280px}.summary td:last-child{text-align:right}.total{font-size:16px;font-weight:bold}.footer{margin-top:24px;text-align:center;color:#555}</style></head><body>",
 "<div class=\"grid\"><div><h1>",escape(bill.store_name??"Store"),"</h1><div>",address,"</div><div>GSTIN: ",escape(bill.gstin??"Not configured"),"</div></div>",
 "<div><h1>TAX INVOICE</h1><div>Invoice: ",escape(bill.bill_number),"</div><div>Date: ",escape(new Date(bill.created_at).toLocaleString()),"</div><div>Customer: ",escape(bill.customer_reference??"Walk-in"),"</div></div></div>",
 "<h2>Item details</h2><table><thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Cess</th><th>Total</th></tr></thead><tbody>",rows,"</tbody></table>",
 "<h2>Payment details</h2><table><thead><tr><th>Method</th><th>Provider</th><th>Status</th><th>Amount (",escape(bill.currency_code),")</th></tr></thead><tbody>",tenderRows,"</tbody></table>",
 "<table class=\"summary\"><tbody><tr><td>Subtotal</td><td>",money(bill.subtotal_minor),"</td></tr><tr><td>Discount</td><td>",money(bill.discount_minor),"</td></tr><tr><td>Taxable value</td><td>",money(bill.taxable_minor),"</td></tr><tr><td>CGST</td><td>",money(taxTotal("cgst_minor")),"</td></tr><tr><td>SGST</td><td>",money(taxTotal("sgst_minor")),"</td></tr><tr><td>IGST</td><td>",money(taxTotal("igst_minor")),"</td></tr><tr><td>Cess</td><td>",money(taxTotal("cess_minor")),"</td></tr><tr class=\"total\"><td>Total</td><td>",money(bill.total_minor)," ",escape(bill.currency_code),"</td></tr><tr><td>Paid</td><td>",money(bill.paid_minor),"</td></tr><tr><td>Balance</td><td>",money(bill.balance_minor),"</td></tr></tbody></table>",
 "<div class=\"footer\">",bill.status==="posted"?"FINAL TAX INVOICE":"PAYMENT PENDING — NOT A FINAL TAX INVOICE","<br/>Thank you for shopping with us.</div></body></html>"].join("");
 const suggested="Receipt-"+bill.bill_number.replace(/[^A-Za-z0-9._-]/g,"_")+".pdf";
 const choice=await dialog.showSaveDialog({title:"Export GST receipt as PDF",defaultPath:suggested,filters:[{name:"PDF document",extensions:["pdf"]}]});
 if(choice.canceled||!choice.filePath)return {saved:false,canceled:true};
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 try{await win.loadURL("data:text/html;charset=utf-8,"+encodeURIComponent(html));const pdf=await win.webContents.printToPDF({pageSize:"A4",printBackground:true,margins:{top:0.35,bottom:0.35,left:0.35,right:0.35}});await writeFile(choice.filePath,pdf,{mode:0o600});return {saved:true,filePath:choice.filePath};}
 finally{if(!win.isDestroyed())win.close();}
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

function privatePrinterHost(host:string){
 if(isIP(host)!==4)return false;
 const p=host.split(".").map(Number);
 return p[0]===10 || p[0]===127 || (p[0]===172&&p[1]>=16&&p[1]<=31) || (p[0]===192&&p[1]===168);
}
function validSerialPath(devicePath:string){
 if(process.platform==="win32")return /^COM[1-9][0-9]*$/i.test(devicePath);
 if(process.platform==="darwin")return /^\/dev\/cu\.[A-Za-z0-9._-]{1,80}$/.test(devicePath);
 return /^\/dev\/(ttyUSB|ttyACM|ttyS)[0-9]{1,3}$/.test(devicePath);
}
function assertPrivatePrinterHost(host:string){
 if(!privatePrinterHost(host))throw new Error("PRINTER_HOST_MUST_BE_PRIVATE_IPV4");
}
function serialSettings(device:HardwareDevice){
 const devicePath=device.config?.devicePath??"";
 if(!validSerialPath(devicePath))throw new Error("UNSUPPORTED_SERIAL_DEVICE_PATH");
 const baud=Number(device.config?.baudRate??9600);
 if(![9600,19200,38400,57600,115200].includes(baud))throw new Error("UNSUPPORTED_SERIAL_BAUD_RATE");
 if(process.platform==="win32")throw new Error("WINDOWS_SERIAL_ADAPTER_NOT_CONFIGURED");
 return {devicePath,baud,args:process.platform==="darwin"?["-f",devicePath,String(baud),"raw","-echo","min","0","time","10"]:["-F",devicePath,String(baud),"raw","-echo","min","0","time","10"]};
}
async function configureSerial(device:HardwareDevice){
 const spec=serialSettings(device);
 await execFileAsync("stty",spec.args,{timeout:5000,maxBuffer:4096,windowsHide:true});
 return spec;
}
async function sendNetworkBytes(host:string,port:number,payload:Buffer){
 assertPrivatePrinterHost(host);
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error("INVALID_PRINTER_PORT");
 return await new Promise<{sentBytes:number}>((resolve,reject)=>{
  const socket=createConnection({host,port});
  let settled=false;
  const finish=(error?:Error)=>{if(settled)return;settled=true;socket.destroy();error?reject(error):resolve({sentBytes:payload.length});};
  socket.setTimeout(5000,()=>finish(new Error("PRINTER_CONNECTION_TIMEOUT")));
  socket.once("error",error=>finish(error));
  socket.once("connect",()=>socket.write(payload,error=>{if(error)return finish(error);socket.end();}));
  socket.once("close",()=>{if(!settled){settled=true;resolve({sentBytes:payload.length});}});
 });
}
async function sendSerialBytes(device:HardwareDevice,payload:Buffer){
 const spec=await configureSerial(device);
 const handle=await open(spec.devicePath,"r+");
 try{await handle.write(payload,0,payload.length,null);return {sentBytes:payload.length,devicePath:spec.devicePath};}
 finally{await handle.close();}
}
function safePrinterText(value:unknown,max:number){
 return String(value??"").replace(/[^\x20-\x7e]/g,"?").split(String.fromCharCode(13)).join(" ").split(String.fromCharCode(10)).join(" ").slice(0,max);
}
function escPosReceipt(input:unknown,columns:number){
 if(!input||typeof input!=="object")throw new Error("INVALID_PRINT_JOB");
 const data=input as {title?:unknown;lines?:unknown;footer?:unknown};
 if(typeof data.title!=="string"||data.title.length>120||!Array.isArray(data.lines)||data.lines.length>100)throw new Error("INVALID_PRINT_JOB");
 if(columns!==32&&columns!==42)throw new Error("INVALID_ESCPOS_COLUMNS");
 const ESC=0x1b,GS=0x1d;
 const chunks:Buffer[]=[Buffer.from([ESC,0x40]),Buffer.from([ESC,0x61,0x01]),Buffer.from(safePrinterText(data.title,columns)+"\n","ascii"),Buffer.from([ESC,0x61,0x00])];
 const nameWidth=columns-14;
 for(const raw of data.lines as any[]){
  const name=safePrinterText(raw?.name,nameWidth).padEnd(nameWidth," ");
  const qty=safePrinterText(raw?.quantity,5).padStart(5," ");
  const amount=safePrinterText(raw?.amount,9).padStart(9," ");
  chunks.push(Buffer.from(name+qty+amount+"\n","ascii"));
 }
 chunks.push(Buffer.from("------------------------------------------".slice(0,columns)+"\n","ascii"));
 chunks.push(Buffer.from([ESC,0x61,0x01]));
 chunks.push(Buffer.from(safePrinterText(data.footer??"Thank you",columns)+"\n\n","ascii"));
 chunks.push(Buffer.from([GS,0x56,0x00]));
 return Buffer.concat(chunks);
}
function enabledDevice(type:string){
 return readHardwareConfig().then(devices=>devices.find(device=>device.enabled&&device.type===type));
}
async function sendToPrinter(device:HardwareDevice,payload:Buffer){
 if(device.connection==="network"){
  const host=device.config?.host??"";
  const port=Number(device.config?.port??9100);
  return sendNetworkBytes(host,port,payload);
 }
 if(device.connection==="serial")return sendSerialBytes(device,payload);
 throw new Error("ESCPOS_REQUIRES_NETWORK_OR_SERIAL_PRINTER");
}
async function printEscPosReceipt(input:unknown){
 const printer=await enabledDevice("receipt_printer");
 if(!printer)throw new Error("NO_ENABLED_RECEIPT_PRINTER");
 const columns=Number(printer.config?.columns??32);
 const result=await sendToPrinter(printer,escPosReceipt(input,columns));
 return {...result,transport:printer.connection,printerId:printer.id};
}
async function kickCashDrawer(){
 const drawer=await enabledDevice("cash_drawer");
 if(!drawer)throw new Error("NO_ENABLED_CASH_DRAWER");
 const printer=await enabledDevice("receipt_printer");
 if(!printer)throw new Error("CASH_DRAWER_REQUIRES_ENABLED_RECEIPT_PRINTER");
 const pin=Number(drawer.config?.drawerPin??0),on=Number(drawer.config?.drawerOnMs??25),off=Number(drawer.config?.drawerOffMs??250);
 if(![0,1].includes(pin)||!Number.isInteger(on)||!Number.isInteger(off)||on<1||on>255||off<1||off>255)
  throw new Error("INVALID_CASH_DRAWER_PULSE_CONFIG");
 const result=await sendToPrinter(printer,Buffer.from([0x1b,0x70,pin,on,off]));
 return {...result,drawerId:drawer.id,pulseSent:true};
}
async function readScale(){
 const device=await enabledDevice("weighing_scale");
 if(!device)throw new Error("NO_ENABLED_WEIGHING_SCALE");
 if(device.connection!=="serial")throw new Error("SCALE_REQUIRES_SERIAL_CONNECTION");
 if(device.config?.protocol && device.config.protocol!=="line_decimal")throw new Error("UNSUPPORTED_SCALE_PROTOCOL");
 const spec=await configureSerial(device);
 const handle=await open(spec.devicePath,"r");
 let raw="";
 try{
  const buffer=Buffer.alloc(1024);
  const result=await handle.read(buffer,0,buffer.length,null);
  raw=buffer.subarray(0,result.bytesRead).toString("ascii");
 }finally{await handle.close();}
 const values=(raw.match(/[-+]?[0-9]+(?:[.,][0-9]+)?/g)??[]).map(value=>Number(value.replace(",","."))).filter(Number.isFinite);
 const stableSamples=Number(device.config?.stableSamples??3);
 if(!Number.isInteger(stableSamples)||stableSamples<1||stableSamples>10)throw new Error("INVALID_SCALE_STABLE_SAMPLE_COUNT");
 if(values.length<stableSamples)throw new Error("SCALE_READING_INSUFFICIENT_SAMPLES");
 const samples=values.slice(-stableSamples);
 const tolerance=Number(device.config?.toleranceKg??0.005);
 if(!Number.isFinite(tolerance)||tolerance<0)throw new Error("INVALID_SCALE_STABILITY_TOLERANCE");
 const unit=device.config?.unit??"kg";
 if(unit!=="kg"&&unit!=="g")throw new Error("INVALID_SCALE_UNIT");
 const rawUnit=unit==="g"?"g":"kg";
 const kgSamples=samples.map(value=>rawUnit==="g"?value/1000:value);
 if(Math.max(...kgSamples)-Math.min(...kgSamples)>tolerance)throw new Error("SCALE_WEIGHT_NOT_STABLE");
 const factor=Number(device.config?.calibrationFactor??1),offset=Number(device.config?.offsetKg??0);
 if(!Number.isFinite(factor)||factor<=0||!Number.isFinite(offset))throw new Error("INVALID_SCALE_CALIBRATION");
 const tareKg=Number(device.config?.tareKg??0);
 if(!Number.isFinite(tareKg)||tareKg<0)throw new Error("INVALID_SCALE_TARE");
 const weightKg=kgSamples.reduce((sum,value)=>sum+value,0)/kgSamples.length*factor+offset-tareKg;
 if(weightKg<0||weightKg>10000)throw new Error("SCALE_WEIGHT_OUT_OF_RANGE");
 return {deviceId:device.id,weightKg:Number(weightKg.toFixed(3)),unit:"kg",stable:true,sampleCount:samples.length,raw:raw.slice(0,256),readAt:new Date().toISOString()};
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
  if(d.config!==undefined){
   if(!d.config||typeof d.config!=="object"||Array.isArray(d.config)||Object.keys(d.config).length>20)throw new Error("INVALID_HARDWARE_DEVICE_CONFIG");
   const allowedKeys=new Set(["host","port","devicePath","baudRate","columns","unit","stableSamples","toleranceKg","calibrationFactor","offsetKg","tareKg","drawerPin","drawerOnMs","drawerOffMs","protocol"]);
   for(const [key,value] of Object.entries(d.config)){if(!allowedKeys.has(key)||typeof value!=="string"||value.length>256)throw new Error("INVALID_HARDWARE_DEVICE_CONFIG");}
   if(d.config.host)assertPrivatePrinterHost(d.config.host);
   if(d.config.devicePath&&!validSerialPath(d.config.devicePath))throw new Error("UNSUPPORTED_SERIAL_DEVICE_PATH");
  }
  if(typeof d.id!=="string"||d.id.length>100||!allowedDeviceTypes.has(d.type)||typeof d.name!=="string"||d.name.length>120||
   !["usb","serial","network","keyboard_wedge","os_printer"].includes(d.connection)||typeof d.enabled!=="boolean")throw new Error("INVALID_HARDWARE_DEVICE");
 }
 await saveHardwareConfig(devices);return {saved:true,count:devices.length};
});
ipcMain.handle("hardware:print-receipt",async(event,input:unknown)=>{assertTrustedSender(event);return printReceipt(input);});
 ipcMain.handle("hardware:export-receipt-pdf",async(event,input:unknown)=>{assertTrustedSender(event);return exportReceiptPdf(input);});
ipcMain.handle("hardware:print-escpos",async(event,input:unknown)=>{assertTrustedSender(event);return printEscPosReceipt(input);});
ipcMain.handle("hardware:kick-drawer",async(event)=>{assertTrustedSender(event);return kickCashDrawer();});
ipcMain.handle("hardware:read-scale",async(event)=>{assertTrustedSender(event);return readScale();});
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
let legacyPlaintextJournalDetected=false;
function serializeSyncJournal<T>(work:()=>Promise<T>):Promise<T>{
 const next=syncJournalTail.then(work,work);
 syncJournalTail=next.then(()=>undefined,()=>undefined);
 return next;
}
function encryptJournalRecord(record:unknown){
 if(!safeStorage.isEncryptionAvailable())throw new Error("OFFLINE_SECURE_STORAGE_UNAVAILABLE");
 const data=safeStorage.encryptString(JSON.stringify(record)).toString("base64");
 return JSON.stringify({version:1,encrypted:true,data});
}
async function appendSyncRecord(record:unknown){
 const file=syncJournalFile();await mkdir(path.dirname(file),{recursive:true});
 const handle=await open(file,"a",0o600);
 try{await handle.writeFile(encryptJournalRecord(record)+"\n");await handle.sync();}
 finally{await handle.close();}
}
async function readSyncJournal(){
 try{
  const source=await readFile(syncJournalFile(),"utf8");
  const rows=[];
  for(const line of source.split("\n").filter(Boolean)){
   try{
    const envelope=JSON.parse(line);
    if(envelope?.encrypted===true&&typeof envelope.data==="string"){
     if(!safeStorage.isEncryptionAvailable())throw new Error("OFFLINE_SECURE_STORAGE_UNAVAILABLE");
     rows.push(JSON.parse(safeStorage.decryptString(Buffer.from(envelope.data,"base64"))));
    }else {rows.push(envelope);legacyPlaintextJournalDetected=true;} // one-time compatibility with the original plaintext journal
   }catch(error){throw new Error("OFFLINE_SYNC_JOURNAL_CORRUPT_OR_UNREADABLE: "+String(error));}
  }
  return rows;
 }catch(error:any){if(error?.code==="ENOENT")return [];throw error;}
}
function journalLastSequence(rows:any[]){
 return rows.reduce((max:number,row:any)=>Math.max(max,Number(row?.event?.sequence??row?.lastSequence??0)||0),0);
}
async function compactSyncJournal(){
 if(!safeStorage.isEncryptionAvailable())throw new Error("OFFLINE_SECURE_STORAGE_UNAVAILABLE");
 const rows=await readSyncJournal();
 const acked=new Set(rows.filter((r:any)=>r.kind==="ack").map((r:any)=>r.eventId));
 const events=rows.filter((r:any)=>r.kind==="event"&&!acked.has(r.event.eventId));
 const records=[{kind:"meta",lastSequence:journalLastSequence(rows)},...events];
 const contents=records.map(encryptJournalRecord).join("\n")+"\n";
 const file=syncJournalFile(),temporary=file+".tmp";
 await mkdir(path.dirname(file),{recursive:true});
 await writeFile(temporary,contents,{mode:0o600});
 const handle=await open(temporary,"r");try{await handle.sync();}finally{await handle.close();}
 await rename(temporary,file);
 legacyPlaintextJournalDetected=false;
 return {pending:events.length,lastSequence:journalLastSequence(rows)};
}
async function saveOfflineSnapshot(snapshot:unknown){
 if(!safeStorage.isEncryptionAvailable())throw new Error("OFFLINE_SECURE_STORAGE_UNAVAILABLE");
 const source=JSON.stringify(snapshot);
 if(source.length>MAX_OFFLINE_SNAPSHOT_BYTES)throw new Error("OFFLINE_SNAPSHOT_TOO_LARGE");
 if(!snapshot||typeof snapshot!=="object")throw new Error("INVALID_OFFLINE_SNAPSHOT");
 const value=snapshot as any;
 if(typeof value.expiresAt!=="string"||Date.parse(value.expiresAt)<=Date.now()||!Array.isArray(value.items)||value.items.length>100)
  throw new Error("INVALID_OR_EXPIRED_OFFLINE_SNAPSHOT");
 const file=offlineSnapshotFile(),temporary=file+".tmp";
 await mkdir(path.dirname(file),{recursive:true});
 await writeFile(temporary,safeStorage.encryptString(source),{mode:0o600});
 const handle=await open(temporary,"r");try{await handle.sync();}finally{await handle.close();}
 await rename(temporary,file);
 return {saved:true,itemCount:value.items.length,expiresAt:value.expiresAt,encrypted:true};
}
async function readOfflineSnapshot(){
 if(!safeStorage.isEncryptionAvailable())return null;
 try{
  const value=JSON.parse(safeStorage.decryptString(await readFile(offlineSnapshotFile())));
  if(Date.parse(value.expiresAt)<=Date.now())return null;
  return value;
 }catch(error:any){if(error?.code==="ENOENT")return null;throw new Error("OFFLINE_SNAPSHOT_CORRUPT_OR_UNREADABLE");}
}
async function clearOfflineSnapshot(){
 try{const {unlink}=await import("node:fs/promises");await unlink(offlineSnapshotFile());}catch{}
 return {cleared:true};
}
ipcMain.handle("offline-snapshot:save",async(event,input:unknown)=>{assertTrustedSender(event);return saveOfflineSnapshot(input);});
ipcMain.handle("offline-snapshot:read",async(event)=>{assertTrustedSender(event);return readOfflineSnapshot();});
ipcMain.handle("offline-snapshot:clear",async(event)=>{assertTrustedSender(event);return clearOfflineSnapshot();});
ipcMain.handle("sync:enqueue",async(event,input:unknown)=>serializeSyncJournal(async()=>{
 assertTrustedSender(event);
 if(!safeStorage.isEncryptionAvailable())throw new Error("OFFLINE_SECURE_STORAGE_UNAVAILABLE");
 if(!input||typeof input!=="object")throw new Error("INVALID_SYNC_EVENT");
 const x=input as Record<string,unknown>;
 if(typeof x.eventType!=="string"||x.eventType.length<3||x.eventType.length>80||
    !x.payload||typeof x.payload!=="object"||Array.isArray(x.payload))throw new Error("INVALID_SYNC_EVENT");
 let journal=await readSyncJournal();
 const acked=new Set(journal.filter((r:any)=>r.kind==="ack").map((r:any)=>r.eventId));
 const pending=journal.filter((r:any)=>r.kind==="event"&&!acked.has(r.event.eventId));
 if(pending.length>=MAX_PENDING_SYNC_EVENTS)throw new Error("OFFLINE_SYNC_QUEUE_LIMIT_REACHED");
 let size=0;try{size=(await stat(syncJournalFile())).size;}catch{}
 if(size>MAX_SYNC_JOURNAL_BYTES){await compactSyncJournal();journal=await readSyncJournal();size=(await stat(syncJournalFile())).size;}
 if(size>MAX_SYNC_JOURNAL_BYTES)throw new Error("OFFLINE_SYNC_JOURNAL_QUOTA_EXCEEDED");
 const sequence=journalLastSequence(journal)+1;
 const record:OfflineEvent={eventId:randomUUID(),sequence,eventType:x.eventType,schemaVersion:1,
  occurredAt:new Date().toISOString(),payload:x.payload as Record<string,unknown>};
 await appendSyncRecord({kind:"event",event:record});
 return record;
}));
ipcMain.handle("sync:list-pending",async(event)=>{
 assertTrustedSender(event);await syncJournalTail;
 const rows=await readSyncJournal();
 const acked=new Set(rows.filter((r:any)=>r.kind==="ack").map((r:any)=>r.eventId));
 return rows.filter((r:any)=>r.kind==="event"&&!acked.has(r.event.eventId)).map((r:any)=>r.event);
});
ipcMain.handle("sync:ack",async(event,input:unknown)=>serializeSyncJournal(async()=>{
 assertTrustedSender(event);
 if(!Array.isArray(input)||input.length>100||input.some(x=>typeof x!=="string"||x.length>64))throw new Error("INVALID_SYNC_ACK");
 for(const eventId of input as string[])await appendSyncRecord({kind:"ack",eventId,at:new Date().toISOString()});
 let size=0;try{size=(await stat(syncJournalFile())).size;}catch{}
 if(size>5*1024*1024)await compactSyncJournal();
 return {acknowledged:(input as string[]).length};
}));
ipcMain.handle("sync:compact",async(event)=>serializeSyncJournal(async()=>{assertTrustedSender(event);return compactSyncJournal();}));
ipcMain.handle("sync:summary",async(event)=>serializeSyncJournal(async()=>{
 assertTrustedSender(event);
 let rows=await readSyncJournal();
 if(legacyPlaintextJournalDetected&&safeStorage.isEncryptionAvailable()){
  await compactSyncJournal();
  rows=await readSyncJournal();
 }
 const acked=new Set(rows.filter((r:any)=>r.kind==="ack").map((r:any)=>r.eventId));
 const pending=rows.filter((r:any)=>r.kind==="event"&&!acked.has(r.event.eventId));
 let bytes=0;try{bytes=(await stat(syncJournalFile())).size;}catch{}
 return {pending:pending.length,lastSequence:journalLastSequence(rows),journalBytes:bytes,encrypted:safeStorage.isEncryptionAvailable()&&!legacyPlaintextJournalDetected};
}));
