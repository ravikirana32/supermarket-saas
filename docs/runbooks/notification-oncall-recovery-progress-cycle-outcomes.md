# Runbook — Recovery Progress Cycle Outcomes (P141)

## Purpose
Use cycle outcome reporting to distinguish remediation completion from verified closure and to identify exhausted or reopened work.

## Outcome definitions
| Outcome | Meaning | Operational interpretation |
|---|---|---|
| `in_progress` | No terminal outcome recorded | Continue monitoring and remediation |
| `recovered` | Recovery owner recorded completion | Await independent closure verification |
| `verified` | Closure verification event recorded | Verified closure; do not infer from completion alone |
| `exhausted` | Progress escalation reached terminal exhaustion | Requires operator takeover/recovery |
| `reopened` | A later progress cycle began after an unverified recovered cycle | Previous remediation attempt did not reach verified closure |

## Superadmin workflow
1. Open Notification Delivery / on-call worker health operations.
2. Set the reporting date range and select **Load cycle outcomes**.
3. Review overall counts and severity cohorts.
4. Compare recovery rate with verified-closure rate; a recovered cycle is not necessarily verified.
5. Review P50/P95 time to recovery and verified closure independently.
6. Use the cycle event history and **Open cycle** drill-down to inspect actor, note and event chronology.
7. Investigate `exhausted` and `reopened` cycles; use the existing recovery ownership/takeover workflow rather than editing outcome rows directly.

## Data and audit rules
- The immutable incident event table remains the source of truth.
- The cycle outcome table is a query-optimized projection maintained by an AFTER INSERT trigger and historical backfill.
- Never update cycle outcomes manually. Correct the underlying incident workflow through its authorized API so that an audited event is written.
- Event inserts using a duplicate idempotency key do not run the AFTER INSERT projection trigger and therefore do not inflate event counts.
- Historical completed events without P140 cycle IDs are paired to the latest preceding progress event when possible. Older incomplete histories may use the finding's current cycle; review those cases during migration acceptance.
- `reopened` means a subsequent progress cycle began after an unverified recovery completion. A verified cycle remains terminal.

## API
`GET /platform/notifications/on-call-recovery-progress-cycle-outcomes?from=YYYY-MM-DD&to=YYYY-MM-DD`

Requires `platform.notifications.delivery.read`. Date range uses the existing maximum 366-day validator.

## Operational validation
Before production rollout, apply and rollback migration 112 in a disposable PostgreSQL environment, verify legacy event backfill, test concurrent insert/idempotency behavior, reconcile cycle counts to source events, and run representative query plans. Full runtime acceptance is still pending until those checks are performed.
