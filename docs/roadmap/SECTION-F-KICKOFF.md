# Section F Kickoff — P298 onward

## Current baseline
- Repository: ravikirana32/supermarket-saas
- Branch: main
- Current phase: P298 — Razorpay Standard Checkout
- Section E source closeout: P291–P297 complete
- Local validation remains owner-deferred.

## Phase sequence
| Phase | Focus | Primary gaps |
|---|---|---|
| P298 | Direct Razorpay Standard Payment Links for authenticated and guest checkout | GAP-133, GAP-140, GAP-177 |
| P299 | Razorpay refund dispatch, webhooks and unknown-outcome reconciliation | GAP-139, GAP-140, GAP-177 |
| P300 | Chargeback ledger posting and evidence retention | GAP-139, GAP-140, dispute gaps |
| P301 | Durable marketplace saga crash recovery and compensation | GAP-180, GAP-187 |
| P302 | Multi-store partial capture and settlement reconciliation | GAP-182 and related marketplace settlement gaps |

The sequence is provisional and is refined after each source-level audit. Do not duplicate P288 Razorpay Route work: marketplace seller split transfers, parent/child allocation snapshots, transfer reversals and reconciliation checkpoints already exist. Standard single-store Payment Links are a separate checkout path.

## P298 delivered scope
- Direct Razorpay Standard Payment Link creation with INR/full-payment policy.
- Authenticated and guest checkout session wiring.
- Per-session-attempt provider references, unknown-outcome lookup recovery and expired-link renewal.
- Signed callback and payment_link.paid webhook.
- Provider API re-fetch, captured payment verification, exact amount/currency/reference/session checks.
- Idempotent callback/webhook replay handling and tenant/store-derived return routing.
- Deployment feature flag and environment contract.

## Remaining Section F focus
P299 now integrates provider refund initiation and refund status webhooks with the existing refund state machine, proportional loyalty/referral reversal, refund accounting and unknown-outcome recovery. P300 will complete dispute/chargeback ledger and evidence lifecycle; P301 and P302 address marketplace saga crash recovery and multi-store settlement gaps.


## P299 delivered scope
- Direct Razorpay refund dispatch for captured INR Standard Checkout payments using the local refund UUID as the stable X-Refund-Idempotency key.
- Signed refund.processed/refund.failed webhooks with provider refund/payment API re-fetch and identity validation.
- Unknown-outcome reconciliation and same-key retry after provider no-match; Store Admin controls require recent MFA for retry.
- Existing partial refund caps and loyalty/referral reversal logic are reused. Chargeback accounting/evidence remain P300.
