import type { RefundDisputeStatus } from "./refund-recovery-contract.js";

export type ProviderDisputeSnapshotStatus = "needs_response" | "under_review" | "won" | "lost" | "closed";

const providerStatusMap: Record<ProviderDisputeSnapshotStatus, RefundDisputeStatus> = {
  needs_response: "open",
  under_review: "evidence_submitted",
  won: "won",
  lost: "lost",
  closed: "closed"
};

export function mapProviderDisputeStatus(status: ProviderDisputeSnapshotStatus): RefundDisputeStatus {
  return providerStatusMap[status];
}

export function isSameProviderDisputeEvent(existing: {
  disputeId: string; providerStatus: string;
}, incoming: { disputeId: string; providerStatus: ProviderDisputeSnapshotStatus }): boolean {
  return existing.disputeId === incoming.disputeId && existing.providerStatus === incoming.providerStatus;
}
