# Notes: acme-client retries (the "before" example)

The same invented question as [`example-log.md`](example-log.md), written the way notes usually are. **Nothing
below is a finding.** Each line is here because the linter refuses it.

- `fetch()` retries a 429 three times.
- [FACT] Retries were added in version 2.0.
- [FACT] It probably honours Retry-After (source: https://example.com/acme-client/2.4/retries, accessed 2026-01-15)
- [FACT] The backoff is exponential (source: the docs, 2026-01-15)
- [FACT] The retry test passes here (measured: `pytest`, yesterday)
- [HYPOTHESIS] Version 1.9 does not retry
- [DECISION] Drop our own retry loop
- [OPEN] Check the 503 case
- [fact] It retries three times
