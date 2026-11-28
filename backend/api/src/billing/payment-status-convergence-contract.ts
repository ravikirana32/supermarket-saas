/**
 * A read-only provider status snapshot is supporting evidence, never a payment
 * instruction. A signed callback remains the authority for financial posting.
 */
export type PaymentStatusEvidence = {
  status: "confirmed" | "failed" | "processing" | "not_found" | "unknown";
  providerReference: string | null;
  providerEventId: string | null;
};
export type SignedPaymentEventIdentity = {
  providerReference: string;
  providerEventId: string;
};
export type PaymentStatusEvidenceDisposition = "compatible" | "reconciliation_required";

export function evaluatePaymentStatusEvidence(
  snapshot: PaymentStatusEvidence | null,
  incoming: SignedPaymentEventIdentity
): PaymentStatusEvidenceDisposition {
  if (!snapshot) return "compatible";
  if (snapshot.status === "failed") return "reconciliation_required";
  if (snapshot.providerReference && snapshot.providerReference !== incoming.providerReference)
    return "reconciliation_required";
  if (snapshot.providerEventId && snapshot.providerEventId !== incoming.providerEventId)
    return "reconciliation_required";
  return "compatible";
}
