export interface AuditIntegrityP207Repository {
  listIntegrityRuns(input: { tenantId: string; limit?: number }): Promise<any[]>;
  getOutboxSummary(input: { tenantId: string }): Promise<Record<string, number | null>>;
  listDeadLetters(input: { tenantId: string; limit?: number }): Promise<any[]>;
  requeueDeadLetter(input: { tenantId: string; outboxId: string; actorId: string; commandId: string; reason: string }): Promise<any>;
}
export function createAuditIntegrityP207Repository(options: {
  db: { query: (...args: any[]) => Promise<any>; transaction: (callback: (transaction: any) => Promise<any>) => Promise<any> };
  queryTypes?: { SELECT?: unknown };
}): AuditIntegrityP207Repository;