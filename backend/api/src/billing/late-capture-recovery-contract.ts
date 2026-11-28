export type LateCaptureRecoveryInput = {
  authenticatedCallback: boolean;
  tenderStatus: string;
  billStatus: string;
  providerStatusConflict: boolean;
  amountMinor: string;
  tenderAmountMinor: string;
  currencyCode: string;
  tenderCurrencyCode: string;
  reservationValidCount: number;
};

/** A late capture creates a refund-liability work item, never a stock issue or sale journal. */
export function shouldCreateLateCaptureRecovery(input: LateCaptureRecoveryInput): boolean {
  if (!input.authenticatedCallback || input.providerStatusConflict) return false;
  if (input.tenderStatus !== "pending" && input.tenderStatus !== "failed") return false;
  if (input.amountMinor !== input.tenderAmountMinor || input.currencyCode.trim().toUpperCase() !== input.tenderCurrencyCode.trim().toUpperCase()) return false;
  if (input.reservationValidCount > 0) return false;
  return input.billStatus !== "pending_payment" || input.reservationValidCount === 0;
}
