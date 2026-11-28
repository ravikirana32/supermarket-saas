# Solution Architecture
**Document ID:** ARCH-001 | **Version:** 1.0 | **Status:** Approved

## 1. Purpose
Define the target architecture for a commercial multi-tenant supermarket SaaS supporting POS, ecommerce, mobile commerce, marketplace, inventory, procurement, accounting and SaaS administration.

## 2. Product surfaces
- SaaS Super Admin.
- Organization Admin.
- Store Admin.
- Electron POS Desktop.
- Independent tenant ecommerce storefronts.
- Common marketplace web application.
- Common marketplace mobile app.
- Tenant-branded mobile apps.
- Store manager and delivery applications (later releases).

## 3. Core architecture
A modular monolith is the initial deployment unit, organized around bounded domains and strict data ownership. Service extraction is permitted when scale, team ownership or availability requirements justify it.

### Core domains
Identity, Tenant, Organization, Store, Catalogue, Pricing, Inventory, Procurement, POS, Commerce, Payments, Marketplace, Fulfilment, Accounting, Subscription, Notification, Reporting, Audit and Sync.

## 4. Technology decisions
- Web: React, Vite, TypeScript, Redux Toolkit, RTK Query, Tailwind CSS and Material UI.
- POS: Electron + React + SQLite, with a restricted main-process hardware bridge.
- Mobile: React Native + Expo.
- Backend: Node.js + Express + TypeScript, REST/OpenAPI and Socket.IO.
- Data: PostgreSQL + PostGIS, Redis, BullMQ, SQLite at terminals, PostgreSQL at store edge.
- ORM/migrations: Sequelize.
- Validation: Zod.
- Testing: Jest, Supertest, Playwright and React Native testing tools.
- Infrastructure: Docker, NGINX, GitHub Actions, OpenTelemetry, Prometheus, Grafana and Sentry.
- Object storage: S3-compatible storage.

## 5. Deployment
Cloud hosts central APIs, central PostgreSQL, Redis, workers, object storage and public web apps. Each store can run an edge node with local API, PostgreSQL, sync agent and device registry. Each POS terminal has a durable local SQLite database and local hardware integration.

## 6. Data consistency
Completed sales, payment events, stock movements and posted journal entries are immutable business facts. Corrections use reversals or compensating entries. Projections such as stock balances are rebuildable from ledgers. All synchronization uses globally unique event IDs, idempotency keys, ordered per-device sequence numbers, acknowledgements and retryable outboxes.

## 7. Marketplace
Initial checkout is single-store. Multi-store checkout later creates a parent marketplace order and independently fulfilled child orders with separate commission, refund and settlement accounting.

## 8. Tenant isolation
Shared database/shared schema is the initial model with tenant_id and resource-scoped authorization. PostgreSQL RLS is defense in depth, not a replacement for application authorization. Enterprise dedicated database deployment may be added later.

## 9. Security
TLS, secrets management, MFA for privileged users, refresh-token rotation, device registration/revocation, encryption, rate limiting, webhook signatures, audit trails, signed POS configuration and backup restoration drills are mandatory.

## 10. Non-goals for P01
No production POS, payment processing, accounting posting, marketplace checkout or production hardware support is claimed by the foundation phase.
