# GR-07 P198 Lockfile Provenance and Frozen Install Runbook

## Before generation
1. Obtain real P182 dependency decisions and owner approval, P180 lockfile approval, and the complete P196 approval chain.
2. Obtain P190 authorization with exact registry origin, pinned pnpm@10.0.0, network/overwrite approval and confirmed rollback plan.
3. Confirm P197 freshness/revocation audit has no blockers.
4. Preserve the existing workspace manifests and record their SHA-256 digest.

## Generation receipt
After a separately authorized operator generates the lockfile, record the actual operator, change reference, UTC timestamp, registry origin, pnpm version, P182 semantic and file hashes, six-manifest digest, P196 ledger SHA-256, P190 authorization SHA-256, lockfile path and lockfile SHA-256. Never populate a successful receipt from a template or estimate.

## Frozen install
Only after approval, record the actual command `pnpm install --frozen-lockfile --ignore-scripts`, operator, start/end timestamps, lockfile and manifest hashes, generation receipt hash and environment fingerprint. Lifecycle scripts must remain disabled for this evidence flow.

## Build evidence
Only after a successful frozen install, record the actual `pnpm -r build` run, workspace scope, operator, timestamps, environment fingerprint, install receipt hash and manifest digest. A build receipt cannot substitute for an install receipt.

## Audit
Run `node scripts/p198-evidence-chain-audit.mjs`. A blocked result is expected until genuine evidence exists. Audit is read-only and never runs generation, installation or build. Retain raw logs and receipts under change control.
