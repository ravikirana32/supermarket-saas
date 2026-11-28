import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

declare global {
  namespace Express { interface Request { requestId?: string; } }
}
export function requestContext(req: Request, res: Response, next: NextFunction) {
  const supplied = req.header("x-request-id");
  const requestId = supplied && /^[A-Za-z0-9._-]{1,100}$/.test(supplied) ? supplied : randomUUID();
  req.requestId = requestId;
  res.setHeader("x-request-id", requestId);
  return next();
}
