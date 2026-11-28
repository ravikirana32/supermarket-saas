# P229 Deployment and Promotion Runbook

1. Generate and approve pnpm-lock.yaml; verify frozen install.
2. Build API, storefront and superadmin images from the same reviewed commit.
3. Scan images, generate SBOM/provenance and publish immutable digests.
4. Configure managed PostgreSQL, Redis, object storage, DNS and TLS.
5. Configure GitHub staging/production Environments and mandatory reviewers.
6. Populate environment variables/secrets in the secret manager; never commit .env files.
7. Run `node scripts/p229-deployment-preflight.mjs --strict` with target environment variables.
8. Render and validate `docker compose -f docker-compose.production.yml config`; run nginx -t before deployment.
9. Apply approved migrations once, take encrypted backup and verify ledger.
10. Promote staging image digests; run smoke, tenant isolation, payment sandbox and backup/restore checks.
11. Obtain independent production approval and promote exactly the same digests.
12. Monitor errors/latency and keep previous immutable digests for application rollback.
13. If schema incompatibility or data corruption occurs, stop promotion and use forward-fix or approved restore procedure.
