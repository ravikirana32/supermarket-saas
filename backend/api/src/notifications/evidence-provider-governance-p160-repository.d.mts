export interface EvidenceProviderActor { id: string; role: "platform_security" | "platform_operations" }
export interface EvidenceProviderGovernanceRepository {
  submitDossier(input: { providerCode: string; dossier: Record<string, unknown>; actor: EvidenceProviderActor }): Promise<any>;
  recordSandboxCertification(input: { providerCode: string; certificateDigest: string; checksPassed: boolean; actor: EvidenceProviderActor }): Promise<any>;
  approve(input: { providerCode: string; decision: "approve" | "reject"; note?: string; actor: EvidenceProviderActor }): Promise<any>;
  revoke(input: { providerCode: string; reason: string; actor: EvidenceProviderActor }): Promise<any>;
  list(): Promise<any[]>;
  audit(providerCode: string): Promise<any[]>;
}
export function createDurableEvidenceProviderGovernance(options: {
  db: { query: (...args: any[]) => Promise<any>; transaction: (callback: (transaction: any) => Promise<any>) => Promise<any> };
  queryTypes?: { SELECT?: unknown };
}): EvidenceProviderGovernanceRepository;
