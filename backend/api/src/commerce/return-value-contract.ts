const quantityPattern=/^\d{1,12}(\.\d{1,3})?$/;
function quantityMilli(value:string):bigint{
 if(!quantityPattern.test(value))throw new Error("INVALID_RETURN_VALUE_QUANTITY");
 const [whole,fraction=""]=value.split(".");
 return BigInt(whole)*1000n+BigInt((fraction+"000").slice(0,3));
}
function roundRatio(amount:bigint,numerator:bigint,denominator:bigint):bigint{
 if(denominator<=0n||numerator<0n||amount<0n)throw new Error("INVALID_RETURN_VALUE_ALLOCATION");
 return (amount*numerator+denominator/2n)/denominator;
}
/** Allocate original line value by cumulative quantity so separate partial returns sum exactly to the original line total. */
export function calculateCumulativeReturnValueMinor(input:{
 lineTotalMinor:string;orderedQuantity:string;previousReturnedQuantity:string;requestedQuantity:string;
}):string{
 if(!/^\d{1,14}$/.test(input.lineTotalMinor))throw new Error("INVALID_RETURN_LINE_TOTAL");
 const total=BigInt(input.lineTotalMinor),ordered=quantityMilli(input.orderedQuantity);
 const previous=quantityMilli(input.previousReturnedQuantity),requested=quantityMilli(input.requestedQuantity);
 if(ordered<=0n||requested<=0n||previous+requested>ordered)throw new Error("RETURN_QUANTITY_EXCEEDS_REMAINING");
 const priorValue=roundRatio(total,previous,ordered);
 const cumulativeValue=roundRatio(total,previous+requested,ordered);
 return (cumulativeValue-priorValue).toString();
}
