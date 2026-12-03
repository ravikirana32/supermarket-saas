# P331 — Finance route and admin idempotency hardening

- Corrected the TDS taxable-base route validator to use a single digit-class escape, matching other minor-unit finance request validators.
- Store Admin now rotates supplier credit-note and GRN-match idempotency keys after successful submissions, avoiding accidental reuse when an operator edits and submits a second document.
