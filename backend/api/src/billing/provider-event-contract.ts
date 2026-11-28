/** Exact provider-event replay semantics shared by payment and refund callbacks. */
export type ProviderEventIdentity={ownerId:string;providerReference:string;payloadHash:string;eventType:string};
export type ProviderEventDisposition="process"|"replay"|"reconciliation_required";
export function resolveProviderEventDisposition(
 existing:ProviderEventIdentity|null,
 incoming:ProviderEventIdentity,
 ownerAlreadyConfirmed:boolean
):ProviderEventDisposition{
 if(existing){
  if(existing.ownerId!==incoming.ownerId||existing.providerReference!==incoming.providerReference||
     existing.payloadHash!==incoming.payloadHash||existing.eventType!==incoming.eventType){
   throw Object.assign(new Error("PROVIDER_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD"),{statusCode:409});
  }
  return "replay";
 }
 return ownerAlreadyConfirmed?"reconciliation_required":"process";
}
