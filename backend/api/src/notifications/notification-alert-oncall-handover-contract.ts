export type HandoverOwner = { userId: string | null; assignedByUserId: string | null; assignmentRoleId: string | null };
export type ExpiredShift = { scheduleId: string; teamRoleId: string; primaryUserId: string; backupUserId?: string | null };
export type NextShiftTarget = { scheduleId: string; teamRoleId: string; userId: string; source: 'primary' | 'backup'; active: boolean; authorized: boolean };
/** Manual assignment is an explicit override; only an unowned role queue or prior on-call owner may move automatically. */
export function mayAutoHandover(owner: HandoverOwner, expired: ExpiredShift): boolean {
  if (owner.assignedByUserId) return false;
  if (owner.userId === null) return owner.assignmentRoleId === expired.teamRoleId;
  return owner.userId === expired.primaryUserId || owner.userId === (expired.backupUserId ?? null);
}
/** Prefer primary, then backup, but reject inactive or unauthorized targets. */
export function selectNextShiftTarget(targets: NextShiftTarget[]): NextShiftTarget | null {
  return [...targets].sort((a,b) => (a.source === b.source ? a.scheduleId.localeCompare(b.scheduleId) : a.source === 'primary' ? -1 : 1))
    .find(x => x.active && x.authorized) ?? null;
}
export function automaticHandoverEventKey(workflowId: string, expiredScheduleId: string, nextScheduleId: string): string {
  return `auto-oncall-handover:${workflowId}:${expiredScheduleId}:${nextScheduleId}`;
}
export function uncoveredHandoverEventKey(workflowId: string, expiredScheduleId: string): string {
  return `auto-oncall-uncovered:${workflowId}:${expiredScheduleId}`;
}
