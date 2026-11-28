# Runbook — GR-07 Evidence Provider Upload Lifecycle (P158)

## Contract
The runtime now expects provider adapters to implement `healthCheck`, `upload`, `retrieve` and `delete`. Upload receives `{ objectKey, bytes, contentType, signal }` and must return `{ uploaded: true, objectKey: exactRequestedKey, sizeBytes: exactByteLength }` plus an optional sanitized request ID.

## Local contract verification
- Run `node backend/api/scripts/evidence-provider-p158-upload-lifecycle-contract-probe.mjs`.
- Run `node backend/api/scripts/verify-p158-evidence-provider-upload-lifecycle.mjs`.
- Run the P155 runtime and P156 certification regression probes.
- Run `node scripts/release-preflight.mjs`.

## Provider adapter implementation requirements
- Implement against the selected provider's official API documentation; do not infer endpoint paths or signing rules.
- Use the approved secret manager through the existing external `secret://` reference.
- Enforce the configured sandbox account and namespace server-side.
- Return success only when the provider confirms the exact key and uploaded byte count.
- Do not log credentials, signed URLs, request bodies or evidence bytes.
- Keep retries bounded. Provider operations must honor abort signals where supported.
- Run the P158 and P156 certification harnesses only against an isolated sandbox.
- Do not run destructive certification against production.

No provider-specific adapter is included in this phase.
