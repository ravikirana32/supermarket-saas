export function validateEvidenceProviderDossier(dossier?: Record<string, unknown>): {
  status: "incomplete" | "ready_for_security_review";
  eligibleForSandboxCertification: boolean;
  eligibleForProduction: false;
  errors: string[];
  dossier: Record<string, unknown>;
};
