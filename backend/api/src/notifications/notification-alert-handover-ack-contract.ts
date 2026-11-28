export type HandoverReceipt = { status: 'pending'|'accepted'|'rejected'|'superseded'; toUserId: string; workflowOwnerUserId: string|null; ackDueAt: string; overdueAt?: string|null };
export function mayRespondToHandover(receipt: HandoverReceipt, actorUserId: string, now = new Date()): boolean {
  return receipt.status === 'pending' && receipt.toUserId === actorUserId && receipt.workflowOwnerUserId === actorUserId && Number.isFinite(Date.parse(receipt.ackDueAt)) && now.getTime() <= Date.parse(receipt.ackDueAt);
}
export function handoverResponseEventKey(receiptId: string, action: 'accepted'|'rejected'): string {
  return `handover-receipt:${receiptId}:${action}`;
}
export function overdueHandoverEventKey(receiptId: string): string { return `handover-receipt:${receiptId}:overdue`; }
export function nextHandoverReEscalationCount(current: number, maximum: number, enabled: boolean): number|null {
  if (!enabled || current >= maximum || current < 0 || maximum < 0) return null;
  return current + 1;
}
