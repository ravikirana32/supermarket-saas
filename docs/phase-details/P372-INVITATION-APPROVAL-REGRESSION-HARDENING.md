# P372 — Invitation approval policy regression hardening

- Corrected invitation creation to load the organization's `invitation_approval_required` setting in its own tenant transaction before deciding whether to queue delivery.
- Added a focused source regression contract for policy lookup and pre-approval delivery suppression.
- Runtime validation remains owner-deferred.
