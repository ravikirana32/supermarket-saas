export type AlertWorkflowStatus = "open" | "acknowledged" | "resolved" | "escalated";
export function canAcknowledge(status: AlertWorkflowStatus): boolean { return status !== "resolved"; }
export function canResolve(status: AlertWorkflowStatus, note: string): boolean { return status !== "resolved" && note.trim().length >= 8 && note.trim().length <= 2000; }
export function escalationDue(input: {enabled:boolean;status:AlertWorkflowStatus;now:number;nextAt:number|null;count:number;max:number}): boolean {
 return input.enabled && input.status !== "resolved" && input.nextAt !== null && input.now >= input.nextAt && input.count < input.max;
}
export function nextEscalation(input:{count:number;max:number;repeatAfterMinutes:number;now:number}):{count:number;nextAt:number|null;status:AlertWorkflowStatus} {
 const count=Math.min(input.max,input.count+1); return {count,nextAt:count<input.max?input.now+input.repeatAfterMinutes*60000:null,status:"escalated"};
}
