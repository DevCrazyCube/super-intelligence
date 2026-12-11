# Does `acme-client` retry a request that got HTTP 429?

**An illustration, not a finding.** `acme-client`, its pages, the scripts and every output below are invented to show
the shape of a log that passes the linter. Nothing here was read or run; do not cite it.

A wrapper in our code adds its own retry loop around `acme_client.fetch()`. Is that loop needed?

**Setup.** acme-client 2.4.0, Python 3.12 on Linux, and a local mock server (`mock_429.py`) that can answer 429.
Every command was run from the project folder.

## Measured

- [FACT] With the mock answering 429 once and then 200, `fetch()` returns 200 and the mock's log shows two
  requests (measured: `python3 try_429.py --once`, 2026-01-15)
- [FACT] With the mock answering 429 every time, `fetch()` raises `RateLimited` after four requests in total
  (measured: `python3 try_429.py --always`, 2026-01-15)
- [FACT] The waits between those four requests were 1, 2 and 4 seconds, from the timestamps in the mock's log
  (measured: logs/mock-429.log, 2026-01-15)

## Read

- [FACT] The documentation page for version 2.4 says `fetch()` retries 429 and 503 responses up to three times
  with exponential backoff (source: https://example.com/acme-client/2.4/retries, accessed 2026-01-15)
- [FACT] The same page says a `Retry-After` header, when present, replaces the computed wait
  (source: https://example.com/acme-client/2.4/retries, accessed 2026-01-15)
- [FACT] The changelog entry for 2.0 says retries were off by default in every earlier version
  (source: https://example.com/acme-client/changelog, accessed 2026-01-15)

## Not yet known

- [HYPOTHESIS] A `Retry-After` header of 10 makes the first wait 10 seconds (test: have the mock send that header
  with its 429 and time the second request) (result: confirmed, by the fact under "Measured later")
- [HYPOTHESIS] Version 1.9 makes one request and raises at once (test: install 1.9 in a fresh virtual environment
  and run `python3 try_429.py --once`)
- [OPEN] Does a retried request count against the server's rate limit again?

## Measured later

- [FACT] With the mock sending a `Retry-After` header of 10, the second request came 10.0 s after the first
  (measured: `python3 try_429.py --once --retry-after 10`, 2026-01-15)

## Decided

- [DECISION] Remove the wrapper's own retry loop (because: `fetch()` already retries a 429 three times with
  backoff, as measured and documented above)

## Not measured

Nothing was run on versions before 2.4; the behaviour before 2.0 is what the changelog says, not something seen.
Only 429 was tried, not 503. How many requests the wrapper and `fetch()` make together was not measured.
