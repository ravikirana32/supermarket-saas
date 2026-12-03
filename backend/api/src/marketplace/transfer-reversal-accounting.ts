export type TransferReversalAssessment =
  | { status: "confirmed" }
  | { status: "pending" }
  | { status: "invalid"; reason: "INVALID_MINOR_UNIT" | "REVERSAL_EXCEEDS_TRANSFER" | "PROVIDER_TOTAL_EXCEEDS_TRANSFER" };

/** Razorpay amount_reversed is cumulative for the whole transfer. */
export function assessTransferReversalTotal(input: {
  providerAmountReversed: string;
  transferAmount: string;
  reversedBefore: string;
  reversalAmount: string;
}): TransferReversalAssessment {
  const values = [input.providerAmountReversed, input.transferAmount, input.reversedBefore, input.reversalAmount];
  if (values.some((value) => !/^[0-9]+$/.test(String(value)))) {
    return { status: "invalid", reason: "INVALID_MINOR_UNIT" };
  }
  const [provider, transfer, before, reversal] = values.map((value) => BigInt(value));
  if (before + reversal > transfer) return { status: "invalid", reason: "REVERSAL_EXCEEDS_TRANSFER" };
  if (provider > transfer) return { status: "invalid", reason: "PROVIDER_TOTAL_EXCEEDS_TRANSFER" };
  return provider >= before + reversal ? { status: "confirmed" } : { status: "pending" };
}


export type TransferReversalSnapshotAssessment =
  | { status: "accepted"; amountReversed: string }
  | { status: "stale"; amountReversed: string }
  | { status: "invalid"; reason: "INVALID_MINOR_UNIT" | "REVERSAL_EXCEEDS_TRANSFER" | "PROVIDER_TOTAL_EXCEEDS_TRANSFER" };

/** Validates a webhook's cumulative snapshot without allowing totals to move backwards. */
export function assessTransferReversalSnapshot(input: {
  providerAmountReversed: string;
  transferAmount: string;
  previousAmountReversed: string;
}): TransferReversalSnapshotAssessment {
  const assessment = assessTransferReversalTotal({
    providerAmountReversed: input.providerAmountReversed,
    transferAmount: input.transferAmount,
    reversedBefore: input.previousAmountReversed,
    reversalAmount: "0",
  });
  if (assessment.status === "invalid") return assessment;
  return assessment.status === "pending"
    ? { status: "stale", amountReversed: input.providerAmountReversed }
    : { status: "accepted", amountReversed: input.providerAmountReversed };
}
