export type NotificationLifecycleStatus='queued'|'processing'|'sent'|'delivered'|'bounced'|'complained'|'failed'|'cancelled'|'dead_letter'|'outcome_unknown';
export function customerSafeNotificationStatus(input:{providerStatus:string|null;outboxStatus:string;providerOutcomeUnknownAt?:string|null;lastErrorCode?:string|null}):NotificationLifecycleStatus{
 const provider=input.providerStatus;
 if(provider==='delivered')return 'delivered';
 if(provider==='bounced')return 'bounced';
 if(provider==='complained')return 'complained';
 if(provider==='permanently_failed')return 'failed';
 if(input.providerOutcomeUnknownAt)return 'outcome_unknown';
 if(input.outboxStatus==='cancelled')return 'cancelled';
 if(input.outboxStatus==='dead_letter')return 'dead_letter';
 if(input.outboxStatus==='processing')return 'processing';
 if(input.outboxStatus==='sent')return 'sent';
 if(input.outboxStatus==='failed')return 'failed';
 return 'queued';
}
export function notificationLifecycleRoot(row:{id:string;idempotency_key?:string|null;parent_id?:string|null}):string{
 const key=row.idempotency_key??'';
 const fallback=key.match(/^notification-fallback:([0-9a-f-]{36}):(email|sms)$/i);
 return row.parent_id??fallback?.[1]??row.id;
}
export function shouldReconcileUnknownOutcome(input:{outboxStatus:string;providerStatus:string|null;sentAt:string|null;updatedAt:string;olderThanMs:number;now?:number}):boolean{
 if(input.providerStatus==='delivered'||input.providerStatus==='bounced'||input.providerStatus==='complained'||input.providerStatus==='permanently_failed')return false;
 if(input.outboxStatus!=='sent'&&input.outboxStatus!=='processing')return false;
 const anchor=input.sentAt??input.updatedAt;
 const age=(input.now??Date.now())-new Date(anchor).getTime();
 return Number.isFinite(age)&&age>=Math.max(60_000,input.olderThanMs);
}
