export type RecoveryBreachEscalationStatus = 'pending' | 'acknowledged' | 'rejected' | 'unassigned' | 'exhausted';
export type RecoveryBreachEscalationAction = 'wait' | 'escalate_level_one' | 'escalate_level_two' | 'exhaust';

export function validateRecoveryBreachAckSla(levelOneMinutes: number, levelTwoMinutes: number): void {
  if (![levelOneMinutes, levelTwoMinutes].every(Number.isInteger) || levelOneMinutes < 1 || levelOneMinutes > 10080 || levelTwoMinutes < 1 || levelTwoMinutes > 20160) {
    throw new Error('INVALID_RECOVERY_BREACH_ACK_SLA');
  }
}

export function resolveRecoveryBreachEscalationAction(input: {
  level: number;
  status: RecoveryBreachEscalationStatus;
  levelOneDelayReached: boolean;
  acknowledgementDeadlinePassed: boolean;
  levelTwoDelayReached: boolean;
}): RecoveryBreachEscalationAction {
  const { level, status, levelOneDelayReached, acknowledgementDeadlinePassed, levelTwoDelayReached } = input;
  if (!Number.isInteger(level) || level < 0 || level > 2) throw new Error('INVALID_RECOVERY_BREACH_ESCALATION_LEVEL');
  if (status === 'exhausted') return 'wait';
  if (level === 0) return levelOneDelayReached ? 'escalate_level_one' : 'wait';
  if (level === 1 && (status === 'rejected' || acknowledgementDeadlinePassed || levelTwoDelayReached)) return 'escalate_level_two';
  if (level === 2 && (status === 'rejected' || acknowledgementDeadlinePassed)) return 'exhaust';
  return 'wait';
}
