# P438 — Secure supplier TDS certificate document upload and review

## Delivered
- Added direct binary supplier-portal uploads for PDF, PNG and JPEG documents, bounded to 2 MiB and validated against both MIME type and file signature.
- Document content is encrypted at rest with AES-256-GCM using a dedicated 32-byte base64 environment key and certificate/tenant-bound associated data.
- Stores encrypted bytes plus filename, MIME type, byte count and SHA-256 digest; duplicate identical uploads are idempotently replayed.
- Added tenant-isolated document metadata, immutable encrypted content, append-only upload/review events and finance MFA maker-checker accept/reject workflow.
- Supplier portal now uploads evidence after certificate submission and displays document review status.
- Portal-submitted certificates are marked document-required. Finance cannot verify them until at least one linked document has been accepted.
- Finance can list, review and MFA-download the decrypted document through authorized endpoints.

## Security boundaries
- Only PDF, PNG and JPEG are accepted; uploads are limited to 2 MiB and are encrypted at rest.
- This phase does not provide malware scanning or government issuer verification. Finance must inspect the evidence before acceptance; a production malware-scanning control remains a separate hardening item.
- Set SUPPLIER_TDS_DOCUMENT_ENCRYPTION_KEY to a base64-encoded 32-byte key and protect it as a deployment secret.

## Acceptance
- Added P438 source contract tests; authored but not executed in this environment.
- Local PostgreSQL/RLS, key-management, TypeScript/build, binary upload and browser acceptance remain owner-deferred.
