export type EvidenceSubmissionStatus = "accepted" | "rejected" | "pending" | "not_found" | "unknown";
export type EvidenceSubmissionAdapter = {
  baseUrl: string;
  apiToken: string;
  acceptedStatuses: string[];
  rejectedStatuses: string[];
  pendingStatuses: string[];
  notFoundStatuses: string[];
};

const DEFAULTS = {
  acceptedStatuses: ["accepted", "submitted"],
  rejectedStatuses: ["rejected", "declined", "failed"],
  pendingStatuses: ["pending", "processing", "in_progress"],
  notFoundStatuses: ["not_found", "missing"]
};
const RESERVED = new Set(["__proto__", "prototype", "constructor"]);

function invalid(): never { throw new Error("REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_INVALID"); }

export function parseEvidenceSubmissionAdapters(raw: string | undefined, isDevelopment: boolean): Record<string, EvidenceSubmissionAdapter> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw ?? "{}"); } catch { invalid(); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) invalid();
  const result: Record<string, EvidenceSubmissionAdapter> = Object.create(null);
  for (const [provider, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(provider) || RESERVED.has(provider) ||
        !value || typeof value !== "object" || Array.isArray(value)) invalid();
    const item = value as Record<string, unknown>;
    if (Object.keys(item).some(key => !["baseUrl", "apiToken", "acceptedStatuses", "rejectedStatuses", "pendingStatuses", "notFoundStatuses"].includes(key))) invalid();
    if (typeof item.baseUrl !== "string" || typeof item.apiToken !== "string" ||
        item.apiToken.length < 24 || item.apiToken.length > 4096 || item.apiToken.trim() !== item.apiToken ||
        /[\r\n]/.test(item.apiToken)) invalid();
    let url: URL;
    try { url = new URL(item.baseUrl); } catch { invalid(); }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url!.hostname);
    if ((url!.protocol !== "https:" && !(isDevelopment && local && url!.protocol === "http:")) ||
        url!.username || url!.password || url!.hash || url!.search) invalid();
    const statuses = (key: keyof typeof DEFAULTS): string[] => {
      const supplied = item[key];
      if (supplied === undefined) return [...DEFAULTS[key]];
      if (!Array.isArray(supplied) || supplied.length < 1 || supplied.length > 20 ||
          supplied.some(v => typeof v !== "string" || !/^[a-z][a-z0-9_ -]{0,39}$/.test(v))) invalid();
      const values = (supplied as string[]).map(v => v.trim().toLowerCase());
      if (new Set(values).size !== values.length) invalid();
      return values;
    };
    const profile: EvidenceSubmissionAdapter = {
      baseUrl: url!.toString().replace(/\/$/, ""), apiToken: item.apiToken,
      acceptedStatuses: statuses("acceptedStatuses"), rejectedStatuses: statuses("rejectedStatuses"),
      pendingStatuses: statuses("pendingStatuses"), notFoundStatuses: statuses("notFoundStatuses")
    };
    const all = [...profile.acceptedStatuses, ...profile.rejectedStatuses, ...profile.pendingStatuses, ...profile.notFoundStatuses];
    if (new Set(all).size !== all.length) invalid();
    result[provider] = profile;
  }
  return result;
}

export function normalizeEvidenceSubmissionStatus(value: unknown, adapter: Pick<EvidenceSubmissionAdapter,
  "acceptedStatuses" | "rejectedStatuses" | "pendingStatuses" | "notFoundStatuses">): EvidenceSubmissionStatus {
  if (typeof value !== "string" || value.length > 40) return "unknown";
  const status = value.trim().toLowerCase();
  if (adapter.acceptedStatuses.includes(status)) return "accepted";
  if (adapter.rejectedStatuses.includes(status)) return "rejected";
  if (adapter.pendingStatuses.includes(status)) return "pending";
  if (adapter.notFoundStatuses.includes(status)) return "not_found";
  return "unknown";
}

export function classifyEvidenceSubmissionHttpStatus(status: number): "accepted" | "ambiguous" | "rejected" {
  if (!Number.isInteger(status) || status < 100 || status > 599) return "ambiguous";
  if (status >= 200 && status < 300) return "accepted";
  if (status < 200 || status >= 300) {
    if (status >= 500 || [408, 409, 425, 429].includes(status) || status < 400) return "ambiguous";
    return "rejected";
  }
  return "rejected";
}

export function isValidProviderSubmissionId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 180 &&
    value.trim() === value && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value);
}
