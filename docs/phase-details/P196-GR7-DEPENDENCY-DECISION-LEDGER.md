# P196 — GR-07 Dependency Policy Decision Ledger, Exception Expiry & Approval Chain Integrity

## Objective
Turn the P182 declaration-drift inventory and P193 proposed policy into a controlled owner decision workflow without choosing or approving dependency versions on behalf of the owner.

## Delivered
- A P196 decision ledger covers each of the five dependency drift groups from P182, preserving every observed specifier.
- Each decision starts `PENDING_OWNER_DECISION`; approved specifier/version, reason, owner, change reference and timestamp remain empty.
- Ledger binds to P182 semantic inventory digest, exact inventory file SHA-256 and all six package manifest hashes.
- Exception validator requires unique ID, package, scope, justification, owner, change reference, ledger hash binding, expiry and explicit status. Expired exceptions are rejected.
- Append-only approval-chain validator checks sequence, predecessor hash, ledger/inventory/manifest bindings and entry hashes.
- Audit states explicitly that hash-chain integrity is not a digital signature or proof of reviewer identity.
- Registry access, lockfile writes, installation and builds remain disabled.

## Owner decisions required
The five groups remain undecided: `@types/react`, `@types/react-dom`, `react`, `typescript`, and `vite`. P196 does not pick versions, alter package manifests, or create approved exceptions.

## Verification
P196 contract tests 14/14 and source verifier 7/7 pass. The live audit is expected to remain blocked because the owner has not supplied completed decision approvals or approval-chain entries. No registry/install/build/runtime actions were run.
