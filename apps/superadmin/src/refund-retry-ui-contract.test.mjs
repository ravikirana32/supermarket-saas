import test from "node:test";
import assert from "node:assert/strict";
import { refundRetryActionErrorMessage, refundRetryActionResultMessage } from "./refund-retry-ui-contract.ts";

test("attempt exhaustion requires manual recovery", () => {
  assert.match(refundRetryActionErrorMessage("REFUND_RETRY_DISPATCH_ATTEMPT_LIMIT_REACHED"), /manual recovery/);
});
test("stale requeue eligibility tells operator to refresh", () => {
  assert.match(refundRetryActionErrorMessage("ONLY_DEFINITIVE_DISPATCH_FAILURE_CAN_BE_REQUEUED"), /Refresh the job/);
});
test("terminal child refund state blocks retry", () => {
  assert.match(refundRetryActionErrorMessage("REFUND_RETRY_INTENT_NOT_PENDING"), /no longer pending/);
});
test("provider reconciliation outage does not invite blind requeue", () => {
  assert.match(refundRetryActionErrorMessage("REFUND_PROVIDER_RECONCILIATION_UNAVAILABLE"), /do not requeue/);
});
test("ambiguous provider outcome remains out of requeue path", () => {
  assert.match(refundRetryActionResultMessage("reconcile", { status: "outcome_unknown" }), /Do not requeue/);
});
test("provider acceptance is not financial refund confirmation", () => {
  assert.match(refundRetryActionResultMessage("reconcile", { status: "submitted" }), /no financial refund was confirmed/);
});
test("provider-reference conflict requires manual review", () => {
  assert.match(refundRetryActionResultMessage("reconcile", { manualReviewRequired: true }), /manual review/);
});
test("unknown API errors use safe refresh-and-inspect guidance", () => {
  assert.match(refundRetryActionErrorMessage("SOME_NEW_ERROR"), /Refresh the retry job/);
});
