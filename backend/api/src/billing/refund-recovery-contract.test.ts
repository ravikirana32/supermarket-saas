import { describe, expect, it } from "vitest";
import { refundRetryDelayMinutes, canTransitionRefundDispute, refundRetryStatusAfterProviderCallback, canRequeueRefundRetryJob, hasRefundProviderReferenceConflict, canDispatchClaimedRefundRetry, refundRetryStatusAfterProviderReconciliation, canApplyRefundRetryReconciliation, canClaimRefundRetryDispatch, refundRetryOperatorRecoveryState, refundRetryDispatchEventView, MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS } from "./refund-recovery-contract.js";

describe("GR-07 refund recovery contracts", () => {
  it("uses bounded exponential retry backoff", () => {
    expect([1,2,3,4,5].map(refundRetryDelayMinutes)).toEqual([15,30,60,120,240]);
    expect(() => refundRetryDelayMinutes(0)).toThrow("REFUND_RETRY_ATTEMPT_OUT_OF_RANGE");
    expect(() => refundRetryDelayMinutes(6)).toThrow("REFUND_RETRY_ATTEMPT_OUT_OF_RANGE");
  });
  it("permits only explicit dispute lifecycle transitions", () => {
    expect(canTransitionRefundDispute("open","evidence_submitted")).toBe(true);
    expect(canTransitionRefundDispute("evidence_submitted","won")).toBe(true);
    expect(canTransitionRefundDispute("won","closed")).toBe(true);
    expect(canTransitionRefundDispute("closed","open")).toBe(false);
    expect(canTransitionRefundDispute("lost","evidence_submitted")).toBe(false);
  });
});


describe("GR-07 refund retry callback lifecycle", () => {
  it("links confirmed callbacks to submitted retry jobs", () => {
    for (const status of ["dispatching", "outcome_unknown", "dispatch_failed", "submitted"] as const) {
      expect(refundRetryStatusAfterProviderCallback(status, "confirmed")).toBe("submitted");
    }
  });
  it("links definitive failed callbacks to failed retry jobs", () => {
    for (const status of ["dispatching", "outcome_unknown", "submitted", "dispatch_failed"] as const) {
      expect(refundRetryStatusAfterProviderCallback(status, "failed")).toBe("dispatch_failed");
    }
  });
  it("does not reopen a cancelled retry job from a late callback", () => {
    expect(refundRetryStatusAfterProviderCallback("cancelled", "confirmed")).toBeNull();
    expect(refundRetryStatusAfterProviderCallback("cancelled", "failed")).toBeNull();
  });
});


describe("GR-07 refund retry requeue lifecycle", () => {
  it("allows requeue only for a definitive dispatch failure with a pending child refund", () => {
    expect(canRequeueRefundRetryJob("dispatch_failed", "pending")).toBe(true);
    expect(canRequeueRefundRetryJob("dispatch_failed", "confirmed")).toBe(false);
    expect(canRequeueRefundRetryJob("dispatch_failed", "failed")).toBe(false);
    expect(canRequeueRefundRetryJob("outcome_unknown", "pending")).toBe(false);
    expect(canRequeueRefundRetryJob("submitted", "pending")).toBe(false);
  });
});


describe("GR-07 provider refund reference consistency", () => {
  it("accepts missing or matching references without overwriting evidence", () => {
    expect(hasRefundProviderReferenceConflict(null, "provider-ref-1")).toBe(false);
    expect(hasRefundProviderReferenceConflict("provider-ref-1", null)).toBe(false);
    expect(hasRefundProviderReferenceConflict("provider-ref-1", "provider-ref-1")).toBe(false);
  });
  it("rejects a conflicting provider reference", () => {
    expect(hasRefundProviderReferenceConflict("provider-ref-1", "provider-ref-2")).toBe(true);
  });
  it("keeps a previously bound provider reference when a callback omits it", () => {
    const existing = "provider-ref-1";
    const incoming = null;
    expect(hasRefundProviderReferenceConflict(existing, incoming)).toBe(false);
    expect(existing ?? incoming).toBe("provider-ref-1");
  });
  it("rejects worker results conflicting with either the retry job or child refund intent", () => {
    const incoming = "provider-ref-new";
    expect(hasRefundProviderReferenceConflict("provider-ref-job", incoming)).toBe(true);
    expect(hasRefundProviderReferenceConflict("provider-ref-intent", incoming)).toBe(true);
    expect(hasRefundProviderReferenceConflict("provider-ref-same", "provider-ref-same")).toBe(false);
  });
});


describe("GR-07 final refund dispatch authorization", () => {
  it("permits only a pending intent with a live dispatch lease", () => {
    expect(canDispatchClaimedRefundRetry("dispatching", "pending", true)).toBe(true);
    expect(canDispatchClaimedRefundRetry("submitted", "pending", true)).toBe(false);
    expect(canDispatchClaimedRefundRetry("dispatching", "confirmed", true)).toBe(false);
    expect(canDispatchClaimedRefundRetry("dispatching", "pending", false)).toBe(false);
    expect(canDispatchClaimedRefundRetry("cancelled", "pending", true)).toBe(false);
  });
});


describe("GR-07 provider reconciliation convergence", () => {
  it("maps accepted and rejected lookups without confirming the financial refund", () => {
    expect(refundRetryStatusAfterProviderReconciliation("accepted")).toBe("submitted");
    expect(refundRetryStatusAfterProviderReconciliation("rejected")).toBe("dispatch_failed");
  });
  it("keeps processing and not-found results ambiguous", () => {
    expect(refundRetryStatusAfterProviderReconciliation("processing")).toBe("outcome_unknown");
    expect(refundRetryStatusAfterProviderReconciliation("not_found")).toBe("outcome_unknown");
  });
  it("applies snapshots only while the retry is ambiguous and intent is pending", () => {
    expect(canApplyRefundRetryReconciliation("outcome_unknown", "pending")).toBe(true);
    expect(canApplyRefundRetryReconciliation("submitted", "pending")).toBe(false);
    expect(canApplyRefundRetryReconciliation("outcome_unknown", "confirmed")).toBe(false);
    expect(canApplyRefundRetryReconciliation("outcome_unknown", "failed")).toBe(false);
  });
});


describe("GR-07 bounded provider dispatch attempts", () => {
  it("allows ready jobs only below the persisted dispatch-attempt ceiling", () => {
    expect(MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS).toBe(10);
    expect(canClaimRefundRetryDispatch("ready", 0)).toBe(true);
    expect(canClaimRefundRetryDispatch("ready", 9)).toBe(true);
    expect(canClaimRefundRetryDispatch("ready", 10)).toBe(false);
    expect(canClaimRefundRetryDispatch("dispatching", 1)).toBe(false);
    expect(canClaimRefundRetryDispatch("ready", -1)).toBe(false);
    expect(canClaimRefundRetryDispatch("ready", 1.5)).toBe(false);
  });
});


describe("GR-07 refund retry operator recovery visibility", () => {
  it("exposes remaining attempts and manual recovery when the dispatch ceiling is reached", () => {
    expect(refundRetryOperatorRecoveryState("cancelled", 10, "pending")).toMatchObject({
      dispatchAttempts: 10, maxDispatchAttempts: 10, remainingDispatchAttempts: 0, exhausted: true, recoveryAction: "manual_recovery_required"
    });
  });
  it("directs ambiguous outcomes to provider reconciliation without authorizing resend", () => {
    expect(refundRetryOperatorRecoveryState("outcome_unknown", 3, "pending").recoveryAction).toBe("reconcile_provider_outcome");
  });
  it("distinguishes scheduled, dispatching and definitive failure states", () => {
    expect(refundRetryOperatorRecoveryState("scheduled", 1, "pending").recoveryAction).toBe("wait_for_schedule");
    expect(refundRetryOperatorRecoveryState("dispatching", 1, "pending").recoveryAction).toBe("monitor_dispatch");
    expect(refundRetryOperatorRecoveryState("dispatch_failed", 1, "pending").recoveryAction).toBe("review_dispatch_failure");
  });
  it("does not recommend recovery actions for terminal refund intents", () => {
    expect(refundRetryOperatorRecoveryState("outcome_unknown", 3, "confirmed").recoveryAction).toBe("no_action");
    expect(refundRetryOperatorRecoveryState("submitted", 3, "pending").recoveryAction).toBe("no_action");
  });
  it("never reports negative remaining attempts for malformed or over-limit counters", () => {
    expect(refundRetryOperatorRecoveryState("ready", 12, "pending").remainingDispatchAttempts).toBe(0);
    expect(refundRetryOperatorRecoveryState("ready", -2, "pending").remainingDispatchAttempts).toBe(10);
  });
});


describe("GR-07 refund retry event history projection", () => {
  it("classifies operator, provider, reconciliation and safety events", () => {
    expect(refundRetryDispatchEventView("operator_requeued")).toMatchObject({ category: "operator" });
    expect(refundRetryDispatchEventView("provider_reference_conflict")).toMatchObject({ category: "safety" });
    expect(refundRetryDispatchEventView("provider_status_accepted")).toMatchObject({ category: "reconciliation" });
    expect(refundRetryDispatchEventView("outcome_unknown")).toMatchObject({ category: "provider" });
    expect(refundRetryDispatchEventView("callback_confirmed")).toMatchObject({ category: "provider" });
    expect(refundRetryDispatchEventView("callback_failed")).toMatchObject({ category: "provider" });
  });
  it("does not expose arbitrary event detail or raw provider response content", () => {
    const view = refundRetryDispatchEventView("unrecognized_provider_payload");
    expect(view.summary).not.toContain("payload");
    expect(view.category).toBe("system");
    expect(Object.keys(view).sort()).toEqual(["category", "eventType", "summary"]);
  });
  it("keeps provider acceptance distinct from financial confirmation", () => {
    expect(refundRetryDispatchEventView("provider_status_accepted").summary).toContain("financial confirmation is still separate");
  });
});
