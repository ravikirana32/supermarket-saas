const roundDiv=(n:bigint,d:bigint)=> (n*2n+d)/(2n*d);
export function allocateProportionalDiscount(bases:bigint[],discount:bigint):bigint[]{
 const total=bases.reduce((a,b)=>a+b,0n);
 if(discount<0n||discount>total)throw new Error("DISCOUNT_OUT_OF_RANGE");
 if(discount===0n)return bases.map(()=>0n);
 let allocated=0n;
 return bases.map((base,index)=>{
  const share=index===bases.length-1?discount-allocated:(discount*base)/total;
  allocated+=share;return share;
 });
}
export function calculateTaxBreakdown(input:{
 grossMinor:bigint;taxableMinor:bigint;discountMinor:bigint;isTaxInclusive:boolean;
 cgstBps:bigint;sgstBps:bigint;igstBps:bigint;cessBps:bigint;interstate:boolean;
}){
 const basis=input.isTaxInclusive?input.grossMinor:input.taxableMinor;
 if(input.discountMinor<0n||input.discountMinor>basis)throw new Error("DISCOUNT_EXCEEDS_LINE_VALUE");
 const parts:Array<[string,bigint]>=input.interstate?[["igst",input.igstBps],["cess",input.cessBps]]
  :[["cgst",input.cgstBps],["sgst",input.sgstBps],["cess",input.cessBps]];
 const totalBps=parts.reduce((a,x)=>a+x[1],0n);
 let taxable:bigint,tax:bigint,total:bigint;
 if(input.isTaxInclusive){
  total=input.grossMinor-input.discountMinor;
  taxable=totalBps===0n?total:roundDiv(total*10000n,10000n+totalBps);
  tax=total-taxable;
 }else{
  taxable=input.taxableMinor-input.discountMinor;
  tax=roundDiv(taxable*totalBps,10000n);
  total=taxable+tax;
 }
 const amounts:any={cgst:0n,sgst:0n,igst:0n,cess:0n};
 const active=parts.filter(x=>x[1]>0n);
 let assigned=0n;
 active.forEach(([name,bps],idx)=>{
  const value=idx===active.length-1?tax-assigned:roundDiv(tax*bps,totalBps);
  amounts[name]=value;assigned+=value;
 });
 return {taxable,tax,total,amounts};
}
