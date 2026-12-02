/// <reference types="vite/client" />
type HardwareDevice={
 id:string;type:"barcode_scanner"|"receipt_printer"|"cash_drawer"|"weighing_scale"|"payment_terminal";
 name:string;connection:"usb"|"serial"|"network"|"keyboard_wedge"|"os_printer";enabled:boolean;provider?:string;config?:Record<string,string>;
};
interface Window {
 posBridge:{
  runtimeInfo:()=>Promise<{appVersion:string;platform:string;secureStorageAvailable:boolean;deviceFingerprint:string}>;
  saveTerminalCredential:(credential:string)=>Promise<{saved:boolean}>;
  readTerminalCredential:()=>Promise<string|null>;
  clearTerminalCredential:()=>Promise<{cleared:boolean}>;
  discoverHardware:()=>Promise<{platform:string;available:boolean;raw?:string;message?:string;devices?:unknown[]}>;
  listHardware:()=>Promise<HardwareDevice[]>;
  saveHardware:(devices:HardwareDevice[])=>Promise<{saved:boolean;count:number}>;
  printReceipt:(receipt:{title:string;lines:Array<{name:string;quantity:string;amount:string}>;footer?:string})=>Promise<{printed:boolean}>;
  exportReceiptPdf:(receipt:{bill:any;lines:any[];tenders:any[]})=>Promise<{saved:boolean;canceled?:boolean;filePath?:string}>;
  printEscPosReceipt:(receipt:{title:string;lines:Array<{name:string;quantity:string;amount:string}>;footer?:string})=>Promise<{sentBytes:number;transport:string;printerId:string}>;
  kickCashDrawer:()=>Promise<{sentBytes:number;drawerId:string;pulseSent:boolean}>;
  readScale:()=>Promise<{deviceId:string;weightKg:number;unit:"kg";stable:boolean;sampleCount:number;raw:string;readAt:string}>;
  enqueueSyncEvent:(event:{eventType:string;payload:Record<string,unknown>})=>Promise<{eventId:string;sequence:number;eventType:string;schemaVersion:number;occurredAt:string;payload:Record<string,unknown>}>;
  listPendingSyncEvents:()=>Promise<Array<{eventId:string;sequence:number;eventType:string;schemaVersion:number;occurredAt:string;payload:Record<string,unknown>}>>;
  acknowledgeSyncEvents:(ids:string[])=>Promise<{acknowledged:number}>;
  syncSummary:()=>Promise<{pending:number;lastSequence:number;journalBytes?:number;encrypted?:boolean}>;
  compactSyncJournal:()=>Promise<{pending:number;lastSequence:number}>;
  saveOfflineSnapshot:(snapshot:unknown)=>Promise<{saved:boolean;itemCount:number;expiresAt:string;encrypted:boolean}>;
  readOfflineSnapshot:()=>Promise<any|null>;
  clearOfflineSnapshot:()=>Promise<{cleared:boolean}>;
 };
}
