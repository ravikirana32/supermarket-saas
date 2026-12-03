import 'dotenv/config';
import { z } from 'zod';

const optionalSecret = z.preprocess(value => value === '' ? undefined : value, z.string().min(32).optional());
const schema = z.object({
  NODE_ENV: z.enum(['development','test','production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(8080),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  CORS_ORIGIN: z.string().default('http://localhost:5174,http://127.0.0.1:5173'),
  PAYMENT_ADAPTER_SECRET: optionalSecret,
  PAYMENT_ADAPTER_SESSION_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  PAYMENT_ADAPTER_PROVIDER_CODE: z.string().trim().min(2).max(60).optional(),
  PAYMENT_ADAPTER_RETURN_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  PAYMENT_ADAPTER_CALLBACK_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  PAYMENT_ADAPTER_CHECKOUT_ORIGINS: z.string().optional(),
  RAZORPAY_STANDARD_CHECKOUT_ENABLED: z.enum(['true','false']).default('false'),
  RAZORPAY_KEY_ID: z.string().trim().min(4).optional(),
  RAZORPAY_KEY_SECRET: z.preprocess(value=>value===''?undefined:value,z.string().min(16).optional()),
  RAZORPAY_WEBHOOK_SECRET: z.preprocess(value=>value===''?undefined:value,z.string().min(16).optional()),
  RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET: z.preprocess(value=>value===''?undefined:value,z.string().min(16).optional()),
  RAZORPAY_REFUNDS_ENABLED: z.enum(['true','false']).default('false'),
  RAZORPAY_REFUND_WEBHOOK_SECRET: z.preprocess(value=>value===''?undefined:value,z.string().min(16).optional()),
  RAZORPAY_PAYMENT_RETURN_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  RAZORPAY_PAYMENT_CALLBACK_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  REFUND_PROVIDER_ADAPTERS_JSON: z.string().optional(),
  PLATFORM_EINVOICE_ADAPTERS_JSON: z.string().optional(),
  REFUND_DISPUTE_WEBHOOK_SECRET: optionalSecret,
  REFUND_DISPUTE_EVIDENCE_STORAGE_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN: z.preprocess(value=>value===''?undefined:value,z.string().min(24).optional()),
  REFUND_DISPUTE_POLLING_ADAPTERS_JSON: z.string().optional(),
  REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_JSON: z.string().optional(),
  MFA_ENCRYPTION_KEY: optionalSecret,
  METRICS_ENABLED: z.enum(['true','false']).default('false'),
  METRICS_BEARER_TOKEN: optionalSecret
}).superRefine((value,ctx)=>{
  if(value.PLATFORM_EINVOICE_ADAPTERS_JSON){
   try{
    const adapters=JSON.parse(value.PLATFORM_EINVOICE_ADAPTERS_JSON);
    if(!adapters||typeof adapters!=="object"||Array.isArray(adapters))throw new Error("invalid map");
    for(const [code,adapter] of Object.entries(adapters) as Array<[string,any]>){
     if(!/^[a-z][a-z0-9_.-]{1,59}$/.test(code)||typeof adapter?.endpoint!=="string"||typeof adapter?.cancelEndpoint!=="string"||typeof adapter?.bearerToken!=="string"||adapter.bearerToken.length<16)throw new Error("invalid adapter");
     for(const endpoint of [adapter.endpoint,adapter.cancelEndpoint]){const parsed=new URL(endpoint);if(parsed.protocol!=="https:"||parsed.username||parsed.password||["localhost","127.0.0.1","::1"].includes(parsed.hostname))throw new Error("unsafe endpoint");}
    }
   }catch{ctx.addIssue({code:z.ZodIssueCode.custom,path:["PLATFORM_EINVOICE_ADAPTERS_JSON"],message:"Must be a provider map with public HTTPS endpoints and bearerToken (16+ chars)"});}
  }
  if(value.METRICS_ENABLED==='true'&&!value.METRICS_BEARER_TOKEN)ctx.addIssue({code:z.ZodIssueCode.custom,path:['METRICS_BEARER_TOKEN'],message:'METRICS_BEARER_TOKEN is required when metrics are enabled'});
  const sessionConfigured=Boolean(value.PAYMENT_ADAPTER_SESSION_URL);
  if(value.RAZORPAY_STANDARD_CHECKOUT_ENABLED==='true'){
   for(const key of ['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_PAYMENT_LINK_WEBHOOK_SECRET','RAZORPAY_PAYMENT_RETURN_URL','RAZORPAY_PAYMENT_CALLBACK_URL'] as const){
    if(!value[key])ctx.addIssue({code:z.ZodIssueCode.custom,path:[key],message:key+' is required when Razorpay Standard Checkout is enabled'});
   }
  }
  if(value.RAZORPAY_REFUNDS_ENABLED==='true'){
   for(const key of ['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_REFUND_WEBHOOK_SECRET'] as const){
    if(!value[key])ctx.addIssue({code:z.ZodIssueCode.custom,path:[key],message:key+' is required when Razorpay refunds are enabled'});
   }
  }
  if(value.NODE_ENV==='production'&&value.RAZORPAY_STANDARD_CHECKOUT_ENABLED==='true'){
   for(const key of ['RAZORPAY_PAYMENT_RETURN_URL','RAZORPAY_PAYMENT_CALLBACK_URL'] as const){
    const raw=value[key];if(raw&&new URL(raw).protocol!=='https:')ctx.addIssue({code:z.ZodIssueCode.custom,path:[key],message:'Razorpay URLs must use HTTPS in production'});
   }
  }
  if(sessionConfigured){
   for(const key of ['PAYMENT_ADAPTER_SECRET','PAYMENT_ADAPTER_PROVIDER_CODE','PAYMENT_ADAPTER_RETURN_URL','PAYMENT_ADAPTER_CALLBACK_URL','PAYMENT_ADAPTER_CHECKOUT_ORIGINS','PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL','PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL'] as const){
    if(!value[key])ctx.addIssue({code:z.ZodIssueCode.custom,path:[key],message:key+' is required when payment session adapter is configured'});
   }
  }
  if(sessionConfigured&&value.PAYMENT_ADAPTER_CHECKOUT_ORIGINS){
   for(const origin of value.PAYMENT_ADAPTER_CHECKOUT_ORIGINS.split(',').map(x=>x.trim()).filter(Boolean)){
    try{const parsed=new URL(origin);if(parsed.origin!==origin||parsed.protocol!=='https:')throw new Error('invalid origin');}
    catch{ctx.addIssue({code:z.ZodIssueCode.custom,path:['PAYMENT_ADAPTER_CHECKOUT_ORIGINS'],message:'Checkout origins must be exact HTTPS origins'});}
   }
  }
  if(value.NODE_ENV==='production'&&sessionConfigured){
   for(const key of ['PAYMENT_ADAPTER_SESSION_URL','PAYMENT_ADAPTER_RETURN_URL','PAYMENT_ADAPTER_CALLBACK_URL','PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL','PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL'] as const){
    const raw=value[key];if(raw&&new URL(raw).protocol!=='https:')ctx.addIssue({code:z.ZodIssueCode.custom,path:[key],message:'Payment adapter URLs must use HTTPS in production'});
   }
  }
});
export const env = schema.parse(process.env);
