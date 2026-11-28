import type { RequestHandler } from "express";

export function securityHeaders(production: boolean): RequestHandler {
  return (request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.setHeader("Cross-Origin-Resource-Policy", "same-site");
    response.setHeader("Content-Security-Policy", "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    response.setHeader("Cache-Control", "no-store");
    if (production && request.secure) response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    return next();
  };
}
