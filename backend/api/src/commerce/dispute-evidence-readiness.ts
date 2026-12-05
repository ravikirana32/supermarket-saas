export type CommerceDisputeEvidenceType="receipt"|"delivery_proof"|"customer_communication"|"product_record"|"other";
export function evaluateCommerceDisputeEvidenceReadiness(input:{
 reasonCode:string;fulfilmentMethod:string;evidenceTypes:string[];evidenceDueAt:string|Date|null;now?:Date;
}){
 const reason=String(input.reasonCode??"").toLowerCase();
 const required:CommerceDisputeEvidenceType[]=["receipt","customer_communication"];
 if(String(input.fulfilmentMethod).toLowerCase()==="delivery")required.push("delivery_proof");
 if(/damag|missing_item|wrong_item|defect|quality|product/.test(reason))required.push("product_record");
 const attached=new Set(input.evidenceTypes);
 const missingEvidenceTypes=required.filter(type=>!attached.has(type));
 const due=input.evidenceDueAt==null?null:new Date(input.evidenceDueAt).getTime();
 const deadlineInvalid=input.evidenceDueAt!=null&&!Number.isFinite(due);
 const deadlinePassed=due!==null&&Number.isFinite(due)&&(input.now??new Date()).getTime()>due;
 return {ready:missingEvidenceTypes.length===0&&!deadlinePassed&&!deadlineInvalid,requiredEvidenceTypes:required,attachedEvidenceTypes:[...attached],missingEvidenceTypes,deadlinePassed,deadlineInvalid};
}
