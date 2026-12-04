# P428 — Holiday ICS parser and provider hardening

## Delivered
- ICS parsing now requires a VCALENDAR envelope and rejects feeds exceeding 50,000 unfolded lines.
- Feed date ranges must be real ISO calendar dates, ordered and no longer than two years.
- Provider codes reject prototype-sensitive names; URL validation normalizes hostnames and rejects IPv4/IPv6 literals, local/internal hosts, credentials, redirects and nonstandard ports.
- Imported holiday summaries strip control characters before persistence.
- Added regression contracts for malformed calendars and parser constraints.

## Validation
- Contracts authored but not executed. External provider network, DNS, API/build and browser acceptance remain owner-deferred.
