export type ContactChallengeState={expiresAt:string|number|Date;attempts:number;consumedAt:string|null};
export function canAcceptContactVerification(state:ContactChallengeState,now=Date.now()):boolean{
 return state.consumedAt===null&&state.attempts<5&&new Date(state.expiresAt).getTime()>now;
}
export function verifiedFallbackContactEligible(input:{sourceChannel:string;contactChannel:string;verifiedAt:string|null;optedInAt:string|null;revokedAt:string|null}):boolean{
 return (input.sourceChannel==="email"||input.sourceChannel==="sms")&&
  (input.contactChannel==="email"||input.contactChannel==="sms")&&input.contactChannel!==input.sourceChannel&&
  input.verifiedAt!==null&&input.optedInAt!==null&&input.revokedAt===null;
}

export function tenantFallbackDirectionAllowed(policy:{enabled:boolean;emailToSms:boolean;smsToEmail:boolean}|null,sourceChannel:string):boolean{
 if(!policy?.enabled)return false;
 if(sourceChannel==="email")return policy.emailToSms;
 if(sourceChannel==="sms")return policy.smsToEmail;
 return false;
}

export function isNotificationFallbackChild(idempotencyKey:string|null|undefined):boolean{
 return typeof idempotencyKey==="string"&&idempotencyKey.startsWith("notification-fallback:");
}
