# P173 — GR-07 Disposable Environment Provisioning & Live Evidence

## Delivery
P173 adds a separate Docker Compose project for PostgreSQL 16/PostGIS and Redis. It binds only to loopback ports 55432 and 56379, uses a unique database/user and dedicated named volume, requires an injected password, and never mounts or reuses the regular application database volume.

A provisioner supports start/status/stop with explicit opt-in. A live acceptance runner verifies the API and delegates to P172 readiness and P171 integrated P168/P169 suites. Evidence is sanitized and owner-only.

## Verification boundary
Source verifier confirms the compose isolation, safety gates and command wiring. This environment has no Docker CLI, so no containers were created and no live database/API acceptance ran. The runtime result remains BLOCKED until run in a Docker-capable environment with dependencies and disposable credentials.
