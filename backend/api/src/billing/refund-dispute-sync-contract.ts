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

export function isStaleProviderDisputeSnapshot(existingLastEventAt:string|Date,incomingOccurredAt:string|Date):boolean{
 const existing=existingLastEventAt instanceof Date?existingLastEventAt.getTime():Date.parse(existingLastEventAt);
 const incoming=incomingOccurredAt instanceof Date?incomingOccurredAt.getTime():Date.parse(incomingOccurredAt);
 return Number.isFinite(existing)&&Number.isFinite(incoming)&&incoming<existing;
}
