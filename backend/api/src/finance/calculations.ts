export function calculateTaxMinor(taxableMinor:string,basisPoints:number):string{
 if(!/^\\d{1,14}$/.test(taxableMinor)||!Number.isInteger(basisPoints)||basisPoints<0||basisPoints>10000)
  throw new Error("INVALID_TAX_INPUT");
 return ((BigInt(taxableMinor)*BigInt(basisPoints)+5000n)/10000n).toString();
}
export function calculateCommissionMinor(baseMinor:string,basisPoints:number):string{
 if(!/^\\d{1,14}$/.test(baseMinor)||!Number.isInteger(basisPoints)||basisPoints<0||basisPoints>5000)
  throw new Error("INVALID_COMMISSION_INPUT");
 return ((BigInt(baseMinor)*BigInt(basisPoints)+5000n)/10000n).toString();
}
export function calculateValuationMinor(quantity:string,unitCostMinor:string):string{
 if(!/^\\d{1,15}(\\.\\d{1,3})?$/.test(quantity)||!/^\\d{1,14}$/.test(unitCostMinor))
  throw new Error("INVALID_VALUATION_INPUT");
 const [whole,frac=""]=quantity.split(".");
 const milli=BigInt(whole)*1000n+BigInt(frac.padEnd(3,"0"));
 return ((milli*BigInt(unitCostMinor)+500n)/1000n).toString();
}
export function assertBalancedJournal(lines:{debitMinor:string;creditMinor:string}[]):string{
 if(lines.length<2)throw new Error("JOURNAL_REQUIRES_TWO_LINES");
 let debit=0n,credit=0n;
 for(const line of lines){
  const d=BigInt(line.debitMinor),c=BigInt(line.creditMinor);
  if(d<0n||c<0n||(d===0n)===(c===0n))throw new Error("JOURNAL_LINE_MUST_HAVE_ONE_POSITIVE_SIDE");
  debit+=d;credit+=c;
 }
 if(debit<=0n||debit!==credit)throw new Error("JOURNAL_NOT_BALANCED");
 return debit.toString();
}

export function quantityToMilli(quantity:string):bigint{
 if(!/^\\d{1,15}(\\.\\d{1,3})?$/.test(quantity))throw new Error("INVALID_VALUATION_QUANTITY");
 const [whole,frac=""]=quantity.split(".");
 return BigInt(whole)*1000n+BigInt(frac.padEnd(3,"0"));
}
