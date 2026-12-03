export type DeliveryOtpIssueDecision = "allowed" | "cooldown" | "hourly_limit" | "invalid";

export function assessDeliveryOtpIssuePolicy(issueCount: number, secondsSinceLastIssue: number | null, maxIssuesPerHour = 5, resendCooldownSeconds = 60): DeliveryOtpIssueDecision {
  if (!Number.isInteger(issueCount) || issueCount < 0 ||
      (secondsSinceLastIssue !== null && (!Number.isFinite(secondsSinceLastIssue) || secondsSinceLastIssue < 0)) ||
      !Number.isInteger(maxIssuesPerHour) || maxIssuesPerHour < 1 ||
      !Number.isInteger(resendCooldownSeconds) || resendCooldownSeconds < 0) return "invalid";
  if (issueCount >= maxIssuesPerHour) return "hourly_limit";
  if (secondsSinceLastIssue !== null && secondsSinceLastIssue < resendCooldownSeconds) return "cooldown";
  return "allowed";
}

/** Only the still-current challenge may become usable after SMS delivery. */
export function canMarkDeliveryOtpChallengeSent(status: string): boolean {
  return status === "sending";
}
