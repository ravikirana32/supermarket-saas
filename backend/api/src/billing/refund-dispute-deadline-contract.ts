export type RefundDisputeDeadlineAlertType = "due_72h" | "due_24h" | "overdue";

export function classifyRefundDisputeDeadline(evidenceDueAt: Date, now: Date): RefundDisputeDeadlineAlertType | null {
  if (!Number.isFinite(evidenceDueAt.getTime()) || !Number.isFinite(now.getTime())) return null;
  const delta = evidenceDueAt.getTime() - now.getTime();
  if (delta <= 0) return "overdue";
  if (delta <= 24 * 60 * 60 * 1000) return "due_24h";
  if (delta <= 72 * 60 * 60 * 1000) return "due_72h";
  return null;
}
