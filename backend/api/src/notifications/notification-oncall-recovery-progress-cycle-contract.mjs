const PROGRESS_EVENTS = new Set([
  'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
  'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
  'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
  'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned','recovery_closure_verified','recovery_completed'
]);

export function isRecoveryProgressCycleEvent(eventType) {
  return PROGRESS_EVENTS.has(eventType);
}

export function groupRecoveryProgressEventsByCycle(events) {
  const cycles = new Map();
  for (const event of events) {
    if (!isRecoveryProgressCycleEvent(event.eventType)) continue;
    if (typeof event.cycleId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event.cycleId)) {
      throw new Error('RECOVERY_PROGRESS_CYCLE_ID_REQUIRED');
    }
    const cycle = cycles.get(event.cycleId) ?? [];
    cycle.push(event);
    cycles.set(event.cycleId, cycle);
  }
  return [...cycles.entries()].map(([cycleId, cycleEvents]) => ({
    cycleId,
    findingId: cycleEvents[0].findingId,
    events: [...cycleEvents].sort((a,b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()),
  }));
}

export function summarizeRecoveryProgressCycle(cycle) {
  const at = type => cycle.events.find(event => event.eventType === type)?.occurredAt ?? null;
  const overdueAt = at('recovery_progress_overdue');
  const escalatedAt = at('recovery_progress_escalated');
  const acknowledgedAt = at('recovery_progress_escalation_acknowledged');
  const minutes = (later, earlier) => later && earlier
    ? Math.max(0, Math.round((new Date(later).getTime() - new Date(earlier).getTime()) / 600) / 100)
    : null;
  return {
    cycleId: cycle.cycleId,
    findingId: cycle.findingId,
    overdueAt,
    escalatedAt,
    acknowledgedAt,
    overdueToEscalationMinutes: minutes(escalatedAt, overdueAt),
    escalationToAcknowledgementMinutes: minutes(acknowledgedAt, escalatedAt),
    eventCount: cycle.events.length,
  };
}
