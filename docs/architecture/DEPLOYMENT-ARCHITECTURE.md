# Deployment Architecture
**Document ID:** ARCH-003 | **Version:** 1.0

## Cloud
- CDN/WAF/DNS.
- NGINX/API ingress.
- API application.
- Background worker.
- PostgreSQL + PostGIS.
- Redis.
- S3-compatible object storage.
- Monitoring and centralized logs.

## Store edge
- Linux mini PC/server, SSD, UPS and wired gigabit LAN.
- Local API and sync agent.
- Local PostgreSQL database.
- Device registry and store-local event queue.
- Secure outbound connection to cloud.

## POS terminal
- Windows desktop initially.
- Electron application.
- SQLite database with durable transactions.
- Hardware adapter service.
- Device identity and signed configuration cache.
- Outbox and sync acknowledgement store.

## Failure modes
- Cloud down: store edge continues.
- Internet down: LAN and edge continue.
- Edge down: terminals continue from local SQLite under configured offline policy.
- Payment provider down: electronic payment is not marked successful without provider confirmation; cash may continue.
- Cloud restored: queued events retry idempotently.

## Production note
P01 only provisions local PostgreSQL/PostGIS and Redis. Cloud and edge deployment manifests are introduced in later phases.
