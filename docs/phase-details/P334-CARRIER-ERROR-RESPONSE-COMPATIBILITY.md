# P334 — Carrier empty error-response compatibility

P334 allows empty response bodies on non-2xx carrier HTTP responses so deterministic 4xx rejections and 404 lookup misses can be classified from their HTTP status. Successful responses still require a bounded valid JSON object. Malformed or oversized non-empty payloads remain rejected, and ambiguous post-dispatch failures remain outcome_unknown.
