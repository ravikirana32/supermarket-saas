export type LifecycleAggregateStatus = 'primary_delivered'|'fallback_delivered'|'delivery_failed'|'delivery_cancelled'|'outcome_unknown'|'fallback_pending'|'primary_pending'|'delivered_unconfirmed'|'no_fallback';
export interface LifecycleAggregateInput {
  primaryStatus:string; primaryProviderStatus:string|null; primaryOutcomeUnknownAt:string|null;
  fallbackOutboxId:string|null; fallbackStatus:string|null; fallbackProviderStatus:string|null;
  fallbackOutcomeUnknownAt:string|null;
}
export function aggregateNotificationLifecycle(input:LifecycleAggregateInput):{status:LifecycleAggregateStatus;requiresOperatorAttention:boolean;terminal:boolean} {
  const terminalProvider=new Set(['delivered','bounced','complained','permanently_failed']);
  if(input.primaryProviderStatus==='delivered')return {status:'primary_delivered',requiresOperatorAttention:false,terminal:true};
  if(input.fallbackProviderStatus==='delivered')return {status:'fallback_delivered',requiresOperatorAttention:false,terminal:true};
  if(input.primaryProviderStatus==='bounced'||input.primaryProviderStatus==='permanently_failed'||input.primaryProviderStatus==='complained'||input.fallbackProviderStatus==='bounced'||input.fallbackProviderStatus==='permanently_failed'||input.fallbackProviderStatus==='complained')return {status:'delivery_failed',requiresOperatorAttention:true,terminal:true};
  if(input.primaryStatus==='cancelled'||input.fallbackStatus==='cancelled')return {status:'delivery_cancelled',requiresOperatorAttention:false,terminal:true};
  if(input.primaryOutcomeUnknownAt||input.fallbackOutcomeUnknownAt)return {status:'outcome_unknown',requiresOperatorAttention:true,terminal:false};
  if(input.fallbackOutboxId&&input.fallbackStatus&&['pending','processing','sent'].includes(input.fallbackStatus))return {status:'fallback_pending',requiresOperatorAttention:false,terminal:false};
  if(input.primaryStatus==='dead_letter'||input.fallbackStatus==='dead_letter')return {status:'delivery_failed',requiresOperatorAttention:true,terminal:true};
  if(input.primaryStatus==='sent'||input.fallbackStatus==='sent')return {status:'delivered_unconfirmed',requiresOperatorAttention:false,terminal:false};
  if(input.fallbackOutboxId)return {status:'fallback_pending',requiresOperatorAttention:false,terminal:false};
  if(input.primaryStatus==='failed')return {status:'delivery_failed',requiresOperatorAttention:true,terminal:true};
  if(input.primaryStatus==='pending'||input.primaryStatus==='processing')return {status:'primary_pending',requiresOperatorAttention:false,terminal:false};
  if([...terminalProvider].includes(input.primaryProviderStatus??''))return {status:'delivery_failed',requiresOperatorAttention:true,terminal:true};
  return {status:'no_fallback',requiresOperatorAttention:false,terminal:false};
}
