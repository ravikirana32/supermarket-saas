# Production NGINX ingress

The production Compose stack uses this NGINX template for three TLS virtual hosts:
- Storefront: `STOREFRONT_HOST` -> private `storefront:80`
- Superadmin: `ADMIN_HOST` -> private `superadmin:80`
- API: `API_HOST` -> private `api:8080`

HTTP is redirected to HTTPS. The ingress forwards request IDs and proxy metadata, applies baseline security headers, and denies the internal metrics path. API and web containers are not published directly.

Mount a valid certificate chain as `fullchain.pem` and key as `privkey.pem` under the read-only certificate directory. Use a certificate covering all three hostnames or replace the shared certificate paths with per-host certificates. Validate the rendered template using `nginx -t` before promotion.

The template is only an ingress configuration; DNS, WAF, certificate renewal, external load balancer, secret management and infrastructure-specific deployment remain operator responsibilities.
