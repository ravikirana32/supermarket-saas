function milli(value:string):bigint{
 if(!/^\d{1,12}(\.\d{1,3})?$/.test(value)||Number(value)<=0)throw new Error("INVALID_QUANTITY");
 const [whole,fraction=""]=value.split(".");
 return BigInt(whole)*1000n+BigInt((fraction+"000").slice(0,3));
}
function decimal4(value:string):bigint{
 if(!/^\d{1,12}(\.\d{1,4})?$/.test(value)||Number(value)<=0)throw new Error("INVALID_REBATE_VALUE");
 const [whole,fraction=""]=value.split(".");
 return BigInt(whole)*10000n+BigInt((fraction+"0000").slice(0,4));
}
export function calculateThreeWayPriceVariance(poUnitPriceMinor:string,invoiceUnitPriceMinor:string,quantity:string):string{
 const delta=BigInt(invoiceUnitPriceMinor)-BigInt(poUnitPriceMinor),q=milli(quantity);
 const numerator=delta*q;
 const rounded=numerator>=0n?(numerator+500n)/1000n:(numerator-500n)/1000n;
 return rounded.toString();
}
export function calculateSupplierRebateMinor(type:"percent"|"per_unit",value:string,baseMinor:string,quantity:string,maximumMinor?:string|null):string{
 const v=decimal4(value),base=BigInt(baseMinor),q=milli(quantity);
 let result=type==="percent"?(base*v)/1000000n:(v*100n*q)/10000000n;
 if(maximumMinor!==undefined&&maximumMinor!==null&&result>BigInt(maximumMinor))result=BigInt(maximumMinor);
 return result.toString();
}
