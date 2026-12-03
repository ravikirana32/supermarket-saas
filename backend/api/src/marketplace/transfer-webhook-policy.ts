export type TransferWebhookAssessment =
  | { status: "accept"; nextStatus: "created" | "processed" | "failed" | "partially_reversed" | "reversed"; reversedMinor: string }
  | { status: "duplicate"; nextStatus: string; reversedMinor: string }
  | { status: "conflict"; reason: "TRANSFER_IDENTITY_MISMATCH" | "CONFLICTING_TERMINAL_TRANSFER_EVENT"; nextStatus: string; reversedMinor: string };

/** Match a provider transfer to the exact marketplace seller allocation before changing its ledger. */
export function matchesMarketplaceTransfer(input: {
  transferId: unknown;
  expectedTransferId: string | null;
  sourcePaymentId: unknown;
  expectedPaymentId: string | null;
  recipient: unknown;
  expectedRecipient: string;
  amount: unknown;
  expectedAmount: string;
  currency: unknown;
  notes: unknown;
  expectedNotes: { parentOrderId: string; parentChildId: string; userId: string; storeId: string };
}): boolean {
  if (typeof input.transferId !== "string" || !/^trf_[A-Za-z0-9]+$/.test(input.transferId)) return false;
  if (input.expectedTransferId && input.transferId !== input.expectedTransferId) return false;
  if (typeof input.sourcePaymentId !== "string" || !input.expectedPaymentId || input.sourcePaymentId !== input.expectedPaymentId) return false;
  if (typeof input.recipient !== "string" || input.recipient !== input.expectedRecipient) return false;
  if (typeof input.amount !== "number" && typeof input.amount !== "string") return false;
  if (!/^[0-9]+$/.test(String(input.amount)) || String(input.amount) !== input.expectedAmount) return false;
  if (typeof input.currency !== "string" || input.currency.toUpperCase() !== "INR") return false;
  if (!input.notes || typeof input.notes !== "object" || Array.isArray(input.notes)) return false;
  const notes = input.notes as Record<string, unknown>;
  return notes.parentOrderId === input.expectedNotes.parentOrderId &&
    notes.parentChildId === input.expectedNotes.parentChildId &&
    notes.userId === input.expectedNotes.userId &&
    notes.storeId === input.expectedNotes.storeId;
}

/** Prevent stale or contradictory transfer events from downgrading an accepted terminal state. */
export function assessTransferWebhookTransition(input: {
  event: "transfer.processed" | "transfer.failed" | "transfer.reversed";
  currentStatus: string;
  currentReversed: string;
  transferAmount: string;
  providerReversed?: string;
}): TransferWebhookAssessment {
  const current = BigInt(input.currentReversed);
  const amount = BigInt(input.transferAmount);
  if (current < 0n || amount <= 0n || current > amount) {
    return { status: "conflict", reason: "TRANSFER_IDENTITY_MISMATCH", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (input.event === "transfer.reversed") {
    if (input.providerReversed === undefined || !/^[0-9]+$/.test(input.providerReversed)) {
      return { status: "conflict", reason: "TRANSFER_IDENTITY_MISMATCH", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
    }
    const next = BigInt(input.providerReversed);
    if (next < current || next > amount) {
      return { status: "conflict", reason: "TRANSFER_IDENTITY_MISMATCH", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
    }
    if (input.currentStatus === "failed" || input.currentStatus === "attention_required") {
      return { status: "conflict", reason: "CONFLICTING_TERMINAL_TRANSFER_EVENT", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
    }
    const nextStatus = next >= amount ? "reversed" : next > 0n ? "partially_reversed" : input.currentStatus;
    if (next === current && nextStatus === input.currentStatus) return { status: "duplicate", nextStatus, reversedMinor: current.toString() };
    return { status: "accept", nextStatus: nextStatus as "created" | "processed" | "failed" | "partially_reversed" | "reversed", reversedMinor: next.toString() };
  }
  if (input.event === "transfer.processed") {
    if (input.currentStatus === "failed" || input.currentStatus === "attention_required") {
      return { status: "conflict", reason: "CONFLICTING_TERMINAL_TRANSFER_EVENT", nextStatus: input.currentStatus, reversedMinor: current.toString() };
    }
    const nextStatus = current >= amount ? "reversed" : current > 0n ? "partially_reversed" : "processed";
    if (input.currentStatus === nextStatus) return { status: "duplicate", nextStatus, reversedMinor: current.toString() };
    return { status: "accept", nextStatus, reversedMinor: current.toString() };
  }
  if (input.currentStatus === "failed") return { status: "duplicate", nextStatus: "failed", reversedMinor: current.toString() };
  if (["processed", "partially_reversed", "reversed", "attention_required"].includes(input.currentStatus)) {
    return { status: "conflict", reason: "CONFLICTING_TERMINAL_TRANSFER_EVENT", nextStatus: input.currentStatus, reversedMinor: current.toString() };
  }
  return { status: "accept", nextStatus: "failed", reversedMinor: current.toString() };
}
export type MarketplaceTransferSnapshotAssessment =
  | { status: "accept" | "duplicate"; nextStatus: "created" | "pending" | "processed" | "failed" | "partially_reversed" | "reversed"; reversedMinor: string }
  | { status: "conflict" | "invalid"; reason: "TRANSFER_SNAPSHOT_STATUS_INVALID" | "TRANSFER_SNAPSHOT_TOTAL_INVALID" | "TRANSFER_SNAPSHOT_TOTAL_STALE" | "TRANSFER_SNAPSHOT_CONTRADICTS_TERMINAL_STATE"; nextStatus: string; reversedMinor: string };

/** Reconcile a provider transfer snapshot without losing previously confirmed reversal totals or terminal failures. */
export function assessMarketplaceTransferSnapshot(input: {
  currentStatus: string;
  currentReversed: string;
  transferAmount: string;
  providerStatus: unknown;
  providerReversed: unknown;
}): MarketplaceTransferSnapshotAssessment {
  const allowed = ["created", "pending", "processed", "failed", "partially_reversed", "reversed"];
  if (typeof input.providerStatus !== "string" || !allowed.includes(input.providerStatus)) {
    return { status: "invalid", reason: "TRANSFER_SNAPSHOT_STATUS_INVALID", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (!/^[0-9]+$/.test(input.currentReversed) || !/^[0-9]+$/.test(input.transferAmount) ||
      (typeof input.providerReversed !== "number" && typeof input.providerReversed !== "string") ||
      !/^[0-9]+$/.test(String(input.providerReversed))) {
    return { status: "invalid", reason: "TRANSFER_SNAPSHOT_TOTAL_INVALID", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  const current = BigInt(input.currentReversed), amount = BigInt(input.transferAmount), incoming = BigInt(String(input.providerReversed));
  if (amount <= 0n || current > amount || incoming > amount) {
    return { status: "invalid", reason: "TRANSFER_SNAPSHOT_TOTAL_INVALID", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (incoming < current) {
    return { status: "conflict", reason: "TRANSFER_SNAPSHOT_TOTAL_STALE", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (["partially_reversed", "reversed"].includes(input.providerStatus) && incoming === 0n) {
    return { status: "invalid", reason: "TRANSFER_SNAPSHOT_TOTAL_INVALID", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (input.providerStatus === "failed" && incoming > 0n) {
    return { status: "conflict", reason: "TRANSFER_SNAPSHOT_CONTRADICTS_TERMINAL_STATE", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (input.currentStatus === "failed" && input.providerStatus !== "failed") {
    return { status: "conflict", reason: "TRANSFER_SNAPSHOT_CONTRADICTS_TERMINAL_STATE", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  if (["processed", "partially_reversed", "reversed"].includes(input.currentStatus) && input.providerStatus === "failed") {
    return { status: "conflict", reason: "TRANSFER_SNAPSHOT_CONTRADICTS_TERMINAL_STATE", nextStatus: input.currentStatus, reversedMinor: input.currentReversed };
  }
  const nextStatus = incoming >= amount ? "reversed" : incoming > 0n ? "partially_reversed" : input.providerStatus as "created" | "pending" | "processed" | "failed";
  if (nextStatus === input.currentStatus && incoming === current) {
    return { status: "duplicate", nextStatus, reversedMinor: current.toString() };
  }
  return { status: "accept", nextStatus, reversedMinor: incoming.toString() };
}
