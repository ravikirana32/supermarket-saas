export type NotificationSlaAlertKey='pending_over_sla'|'unknown_outcome'|'provider_failure_spike'|'fallback_failure_spike';
export interface NotificationSlaThresholds { pendingAgeMinutes:number; unknownAgeMinutes:number; providerFailureCount:number; fallbackFailureCount:number; }
export interface NotificationSlaObservation { pendingOverAge:number; unknownOutcomes:number; providerFailures:number; fallbackFailures:number; }
export interface NotificationSlaAlert { key:NotificationSlaAlertKey; severity:'warning'|'critical'; observed:number; threshold:number; }
export function evaluateNotificationSla(observed:NotificationSlaObservation,thresholds:NotificationSlaThresholds):NotificationSlaAlert[]{
 const specs:[NotificationSlaAlertKey,number,number][]=[['pending_over_sla',observed.pendingOverAge,thresholds.pendingAgeMinutes],['unknown_outcome',observed.unknownOutcomes,thresholds.unknownAgeMinutes],['provider_failure_spike',observed.providerFailures,thresholds.providerFailureCount],['fallback_failure_spike',observed.fallbackFailures,thresholds.fallbackFailureCount]];
 return specs.filter(([,count,limit])=>count>=limit&&limit>0).map(([key,count,limit])=>({key,observed:count,threshold:limit,severity:key==='unknown_outcome'||count>=limit*2?'critical':'warning'}));
}
export function fallbackEffectiveness(fallbacks:{attempted:number;delivered:number;failed:number}){
 const denominator=Math.max(0,fallbacks.attempted);
 return {attempted:denominator,delivered:fallbacks.delivered,failed:fallbacks.failed,deliveryRate:denominator?Math.round(fallbacks.delivered/denominator*10000)/100:0};
}
