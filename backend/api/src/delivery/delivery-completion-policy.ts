/** Carrier status and generic operator transitions must never replace OTP/POD evidence. */
export function requiresRecipientProofForDeliveryCompletion(nextStatus: string): boolean {
  return nextStatus === "delivered";
}
