export function inspectDatabaseTarget(value) {
  if (!value) return { ok: false, reason: "DATABASE_URL_MISSING" };
  let url;
  try { url = new URL(value); } catch { return { ok: false, reason: "DATABASE_URL_INVALID" }; }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) return { ok: false, reason: "DATABASE_URL_PROTOCOL" };
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database || !/(?:^|[_-])(test|tests|integration|sandbox|ci)(?:$|[_-])/i.test(database)) return { ok: false, reason: "DATABASE_NAME_NOT_DISPOSABLE" };
  if (/(?:prod|production|live|customer)/i.test(database)) return { ok: false, reason: "DATABASE_NAME_PRODUCTION_LIKE" };
  const host = url.hostname.toLowerCase();
  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "postgres", "db", "database"]);
  if (!localHosts.has(host) && !host.endsWith(".localhost") && !host.endsWith(".test") && !host.endsWith(".internal")) {
    return { ok: false, reason: "DATABASE_HOST_NOT_LOCAL_OR_TEST" };
  }
  return { ok: true, database, host };
}

export function inspectApiOrigin(value) {
  if (!value) return { ok: false, reason: "API_ORIGIN_MISSING" };
  let url;
  try { url = new URL(value); } catch { return { ok: false, reason: "API_ORIGIN_INVALID" }; }
  if (!["http:", "https:"].includes(url.protocol)) return { ok: false, reason: "API_ORIGIN_PROTOCOL" };
  if (url.username || url.password || url.search || url.hash) return { ok: false, reason: "API_ORIGIN_CONTAINS_SENSITIVE_COMPONENTS" };
  if (url.pathname !== "/" && url.pathname !== "") return { ok: false, reason: "API_ORIGIN_MUST_BE_ORIGIN_ONLY" };
  if (/(?:prod|production|live)/i.test(url.hostname)) return { ok: false, reason: "API_HOST_PRODUCTION_LIKE" };
  const host = url.hostname.toLowerCase();
  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "api", "backend"]);
  if (!localHosts.has(host) && !host.endsWith(".localhost") && !host.endsWith(".test") && !host.endsWith(".internal")) {
    return { ok: false, reason: "API_HOST_NOT_LOCAL_OR_TEST" };
  }
  return { ok: true, origin: url.origin, host };
}
