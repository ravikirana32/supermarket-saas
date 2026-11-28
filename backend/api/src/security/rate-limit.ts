import type { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";

type LimitRow = { request_count: number; window_started_at: Date };
let cleanupTick = 0;
/** Shared PostgreSQL-backed limiter: atomic across API instances; Redis can replace the store without changing route contracts. */
export function rateLimit(options: { windowMs: number; max: number; key?: (req: Request) => string }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawKey = options.key?.(req) ?? req.ip ?? "unknown";
      cleanupTick += 1;
      if (cleanupTick % 500 === 0) void sequelize.query("DELETE FROM platform.api_rate_limit_buckets WHERE updated_at < now() - interval '24 hours'").catch(() => undefined);
      const bucketKey = crypto.createHash("sha256").update(rawKey).digest("hex");
      const rows = await sequelize.query<LimitRow>(
        `INSERT INTO platform.api_rate_limit_buckets(bucket_key,window_started_at,request_count,updated_at)
         VALUES(:bucketKey,now(),1,now())
         ON CONFLICT(bucket_key) DO UPDATE SET
           window_started_at=CASE WHEN platform.api_rate_limit_buckets.window_started_at + (:windowMs * interval '1 millisecond') <= now() THEN now() ELSE platform.api_rate_limit_buckets.window_started_at END,
           request_count=CASE WHEN platform.api_rate_limit_buckets.window_started_at + (:windowMs * interval '1 millisecond') <= now() THEN 1 ELSE platform.api_rate_limit_buckets.request_count+1 END,
           updated_at=now()
         RETURNING request_count,window_started_at`,
        { replacements: { bucketKey, windowMs: options.windowMs }, type: QueryTypes.SELECT }
      );
      const bucket = rows[0];
      const resetAt = new Date(new Date(bucket.window_started_at).getTime() + options.windowMs);
      res.setHeader("RateLimit-Limit", String(options.max));
      res.setHeader("RateLimit-Remaining", String(Math.max(0, options.max - Number(bucket.request_count))));
      res.setHeader("RateLimit-Reset", String(Math.ceil(resetAt.getTime() / 1000)));
      if (Number(bucket.request_count) > options.max) return res.status(429).json({ error: "RATE_LIMIT_EXCEEDED" });
      return next();
    } catch (error) { return next(error); }
  };
}
