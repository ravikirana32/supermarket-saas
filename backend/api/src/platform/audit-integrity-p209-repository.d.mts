export function createAuditIntegrityP209Repository(options?: { db: any; queryTypes?: { SELECT?: unknown } }): {
  listProviders(input: { tenantId: string; limit?: number }): Promise<any[]>;
  registerProvider(input: Record<string, any>): Promise<any>;
  approveProvider(input: Record<string, any>): Promise<any>;
  requestRotation(input: Record<string, any>): Promise<any>;
  activateRotation(input: Record<string, any>): Promise<any>;
  revokeProvider(input: Record<string, any>): Promise<any>;
  listIncidents(input: { tenantId: string; limit?: number; status?: string | null }): Promise<any[]>;
  reportIncident(input: Record<string, any>): Promise<any>;
  transitionIncident(input: Record<string, any>): Promise<any>;
  evaluateOperationalSignals(input: { tenantId: string; actorId: string }): Promise<any[]>;
};
