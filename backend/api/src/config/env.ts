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
  REFUND_DISPUTE_WEBHOOK_SECRET: optionalSecret,
  REFUND_DISPUTE_EVIDENCE_STORAGE_URL: z.preprocess(value=>value===''?undefined:value,z.string().url().optional()),
  REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN: z.preprocess(value=>value===''?undefined:value,z.string().min(24).optional()),
  REFUND_DISPUTE_POLLING_ADAPTERS_JSON: z.string().optional(),
  REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_JSON: z.string().optional(),
  MFA_ENCRYPTION_KEY: optionalSecret,
  METRICS_ENABLED: z.enum(['true','false']).default('false'),
  METRICS_BEARER_TOKEN: optionalSecret
}).superRefine((value,ctx)=>{
  if(value.METRICS_ENABLED==='true'&&!value.METRICS_BEARER_TOKEN)ctx.addIssue({code:z.ZodIssueCode.custom,path:['METRICS_BEARER_TOKEN'],message:'METRICS_BEARER_TOKEN is required when metrics are enabled'});
});
export const env = schema.parse(process.env);
