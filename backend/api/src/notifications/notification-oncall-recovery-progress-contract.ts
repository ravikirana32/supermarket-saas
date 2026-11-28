export type RecoveryProgressState = 'not_started' | 'on_track' | 'overdue' | 'completed' | 'verified';

export function validateRecoveryProgressSla(minutes: number): void {
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 20160) {
    throw new Error('INVALID_RECOVERY_PROGRESS_SLA');
  }
}

export function resolveRecoveryProgressState(input: {
  acknowledged: boolean;
  dueAt: Date | string | null;
  now: Date | string;
  completed: boolean;
  verified: boolean;
}): RecoveryProgressState {
  if (input.verified) return 'verified';
  if (input.completed) return 'completed';
  if (!input.acknowledged || !input.dueAt) return 'not_started';
  return new Date(input.dueAt).getTime() <= new Date(input.now).getTime() ? 'overdue' : 'on_track';
}

export function validateRecoveryProgressUpdate(input: {
  escalationAcknowledged: boolean;
  recoveryCompleted: boolean;
  note: string;
}): void {
  if (!input.escalationAcknowledged) throw new Error('RECOVERY_ESCALATION_ACKNOWLEDGEMENT_REQUIRED');
  if (input.recoveryCompleted) throw new Error('RECOVERY_ALREADY_COMPLETED');
  if (input.note.trim().length < 8 || input.note.trim().length > 500) throw new Error('INVALID_RECOVERY_PROGRESS_NOTE');
}

export function validateRecoveryClosure(input: {
  recoveryCompleted: boolean;
  alreadyVerified: boolean;
  note: string;
}): void {
  if (!input.recoveryCompleted) throw new Error('RECOVERY_COMPLETION_REQUIRED');
  if (input.alreadyVerified) throw new Error('RECOVERY_CLOSURE_ALREADY_VERIFIED');
  if (input.note.trim().length < 12 || input.note.trim().length > 500) throw new Error('INVALID_RECOVERY_CLOSURE_NOTE');
}
