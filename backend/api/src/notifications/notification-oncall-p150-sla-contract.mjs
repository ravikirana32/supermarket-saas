import { createHash } from 'node:crypto';

const ACTIVE = new Set(['queued','assigned','in_progress','pending_verification']);
export function isP150ManualRepairOverdue(task, now = new Date()) {
  if (!ACTIVE.has(task?.status) || !task?.dueAt) return false;
  const due = new Date(task.dueAt);
  if (Number.isNaN(due.getTime())) throw new Error('INVALID_MANUAL_REPAIR_DUE_AT');
  return due.getTime() < new Date(now).getTime();
}
export function manualRepairEscalationIdentity({taskId,dueAt,priority}) {
  if (!taskId || !dueAt || !['low','normal','high','critical'].includes(priority)) throw new Error('INVALID_MANUAL_REPAIR_ESCALATION');
  return `${taskId}:${new Date(dueAt).toISOString()}:${priority === 'critical' ? 'critical_overdue' : 'overdue'}`;
}
export function computeManualRepairEvidenceSha256(bytes) {
  if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) throw new Error('EVIDENCE_BYTES_REQUIRED');
  if (!bytes.length || bytes.length > 640 * 1024) throw new Error('EVIDENCE_SIZE_INVALID');
  return createHash('sha256').update(bytes).digest('hex');
}
export function validateManualRepairEvidenceStorageReceipt({objectKey,expectedPrefix,sha256,expectedSha256,sizeBytes,expectedSizeBytes}) {
  if (typeof objectKey !== 'string' || !objectKey.startsWith(`${expectedPrefix}/`) || objectKey.includes('..') || objectKey.includes('\\\\')) return false;
  return sha256 === expectedSha256 && /^[a-f0-9]{64}$/.test(expectedSha256) && sizeBytes === expectedSizeBytes;
}
