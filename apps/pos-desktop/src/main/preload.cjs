const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("posBridge",{
 runtimeInfo:()=>ipcRenderer.invoke("pos:runtime-info"),
 discoverHardware:()=>ipcRenderer.invoke("hardware:discover"),
 listHardware:()=>ipcRenderer.invoke("hardware:list"),
 saveHardware:(devices)=>ipcRenderer.invoke("hardware:save",devices),
 printReceipt:(receipt)=>ipcRenderer.invoke("hardware:print-receipt",receipt),
 printEscPosReceipt:(receipt)=>ipcRenderer.invoke("hardware:print-escpos",receipt),
 kickCashDrawer:()=>ipcRenderer.invoke("hardware:kick-drawer"),
 readScale:()=>ipcRenderer.invoke("hardware:read-scale"),
 saveTerminalCredential:(credential)=>ipcRenderer.invoke("pos:credential:save",credential),
 readTerminalCredential:()=>ipcRenderer.invoke("pos:credential:read"),
 clearTerminalCredential:()=>ipcRenderer.invoke("pos:credential:clear"),
 enqueueSyncEvent:(event)=>ipcRenderer.invoke("sync:enqueue",event),
 listPendingSyncEvents:()=>ipcRenderer.invoke("sync:list-pending"),
 acknowledgeSyncEvents:(ids)=>ipcRenderer.invoke("sync:ack",ids),
 syncSummary:()=>ipcRenderer.invoke("sync:summary")
});
