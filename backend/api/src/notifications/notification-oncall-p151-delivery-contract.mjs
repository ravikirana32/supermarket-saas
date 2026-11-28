export function classifyManualRepairSlaNotification(row) {
  if (!row || row.dispatchStatus === 'no_recipient') return 'no_recipient';
  if (row.dispatchStatus === 'suppressed') return 'suppressed';
  if (row.providerDeliveryStatus === 'delivered') return 'delivered';
  if (['bounced','complained','permanently_failed'].includes(row.providerDeliveryStatus)) return 'provider_failed';
  if (row.outboxStatus === 'dead_letter') return 'dead_letter';
  if (row.outboxStatus === 'failed') return 'retry_pending';
  if (row.outboxStatus === 'sent') return 'accepted_by_provider';
  if (row.outboxStatus === 'processing') return 'processing';
  if (row.outboxStatus === 'pending') return 'queued';
  return 'unknown';
}
export function canRecoverManualRepairSlaNotification(row) {
  return Boolean(row && row.dispatchStatus === 'queued' && row.outboxStatus === 'dead_letter' &&
    row.providerDeliveryStatus === 'pending' && row.deliveryFailureClass !== 'permanent' &&
    Number(row.operatorRequeueCount) < 3 && Number(row.attempts) < 20);
}
export function manualRepairSlaNotificationIdempotencyKey(escalationId, channel) {
  if (!Number.isSafeInteger(Number(escalationId)) || Number(escalationId) <= 0 || !['email','sms'].includes(channel))
    throw new Error('INVALID_MANUAL_REPAIR_SLA_DISPATCH');
  return `manual-repair-sla:${escalationId}:${channel}`;
}
export function validateManualRepairEvidenceMetadata(input) {
  return Boolean(input && typeof input.objectKey === 'string' &&
    input.objectKey.startsWith(`platform/manual-repairs/${input.taskId}/`) &&
    ['application/pdf','image/jpeg','image/png'].includes(input.contentType) &&
    Number.isSafeInteger(Number(input.sizeBytes)) && Number(input.sizeBytes) > 0 &&
    Number(input.sizeBytes) <= 655360 && /^[a-f0-9]{64}$/.test(input.sha256 ?? '') &&
    Boolean(input.storageVerifiedAt));
}
export function canSetEvidenceRetention(createdAt, retentionUntil) {
  const created = new Date(createdAt).getTime(), until = new Date(retentionUntil).getTime();
  return Number.isFinite(created) && Number.isFinite(until) && until > created;
}
export function currentEvidenceLegalHold(events = []) {
  const latest = [...events].filter(x => ['legal_hold_applied','legal_hold_released'].includes(x.eventType))
    .sort((a,b) => new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime())[0];
  return latest?.eventType === 'legal_hold_applied';
}

export function canAcknowledgeManualRepairSlaEscalation(input, actorUserId) {
  return Boolean(input && input.activeUser === true &&
    ['queued','assigned','in_progress','pending_verification'].includes(input.taskStatus) &&
    input.currentAssignee === actorUserId && !input.alreadyAcknowledged);
}
