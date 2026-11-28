export function filterManualRepairQueue(tasks=[],{status='all',priority='all',overdueOnly=false}={}) {
 return tasks.filter(task=>(status==='all'||task.status===status)&&(priority==='all'||task.priority===priority)&&(!overdueOnly||task.overdue===true));
}
export function canCloseDiscrepancyWithManualRepair({linkedTaskStatus=null}={}) {
 if(linkedTaskStatus===null) return {allowed:true,reason:'no_manual_repair_task'};
 if(linkedTaskStatus==='verified') return {allowed:true,reason:'manual_repair_independently_verified'};
 return {allowed:false,reason:'manual_repair_must_be_verified'};
}
export function summarizeManualRepairDashboard(tasks=[]) {
 const result={total:tasks.length,overdue:0,critical:0,pendingVerification:0,unassigned:0};
 for(const task of tasks){
  if(task.overdue===true)result.overdue++;
  if(task.priority==='critical')result.critical++;
  if(task.status==='pending_verification')result.pendingVerification++;
  if(!task.assignedTo)result.unassigned++;
 }
 return result;
}
