# P188 — GR-07 Approval Validator Hardening

## Objective
Make human dependency and lockfile approvals precise, complete and tied to the exact affected workspaces and dependency inventory.

## Delivered
- P182 `retain-with-rationale` decisions now require exactly one rationale for every affected workspace, rejecting missing, duplicate and unexpected workspace entries.
- P182 regression fixtures verify valid exact coverage, missing/duplicate/unexpected workspaces, unlisted selected specs and duplicate dependency decisions.
- P180 lockfile evidence now requires exactly one review decision for each current P182 drift group.
- P180 timestamps must be valid timezone-qualified ISO-8601 values; lockfile SHA must be a lowercase 64-character SHA-256; registry must be a credential-free HTTPS origin without path, query or fragment.
- Credential scanning and existing approval/lockfile gates remain active.

## Current state
Source validator hardening and offline fixture regression only. The P182 fixture is written temporarily and deleted after each test run. It is explicitly marked as test-only and never retained as owner approval. Actual P182/P180 approval and lockfile remain absent.

## Limitations
No package versions were selected, no human approval was created, and no registry, lockfile, installation or build action was performed.
