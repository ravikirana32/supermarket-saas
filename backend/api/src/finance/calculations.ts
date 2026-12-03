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

export function decimalMajorToMinor(value:string):bigint{
 if(!/^\\d{1,12}(\\.\\d{1,6})?$/.test(value))throw new Error("INVALID_MAJOR_CURRENCY_AMOUNT");
 const [whole,fraction=""]=value.split(".");
 const numerator=BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,"0"));
 return (numerator+5000n)/10000n;
}
export function calculateSupplierInvoiceMatch(quantityMilli:bigint,invoiceUnitPriceMinor:bigint,poUnitPriceMinor:bigint){
 if(quantityMilli<=0n||invoiceUnitPriceMinor<0n||poUnitPriceMinor<0n)throw new Error("INVALID_SUPPLIER_INVOICE_MATCH_INPUT");
 const round=(value:bigint)=>value>=0n?(value+500n)/1000n:-((-value+500n)/1000n);
 return {
  invoiceLineValueMinor:round(quantityMilli*invoiceUnitPriceMinor).toString(),
  varianceMinor:round(quantityMilli*(invoiceUnitPriceMinor-poUnitPriceMinor)).toString()
 };
}
