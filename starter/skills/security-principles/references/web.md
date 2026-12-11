# Web apps and APIs

Checklists for any web frontend, API or worker. Framework names are examples; the rule holds for the others too.
Where this file and a project's own `SECURITY.md` disagree, the project's file wins.

## Authentication and sessions

- Prefer a maintained auth library or an identity provider (OpenID Connect) to login code of your own.
- Passwords (NIST SP 800-63B-4, OWASP Authentication Cheat Sheet): at least 15 characters when the password is the only
  factor, at least 8 when it is part of MFA; allow at least 64; no composition rules; check new passwords against a list
  of common and breached passwords. Offer MFA, preferably passkeys or an authenticator app.
- Hash passwords with Argon2id at no less than OWASP's minimum (19 MiB of memory, 2 iterations, parallelism 1). If
  Argon2id is not available, use scrypt; bcrypt only on existing systems (OWASP Password Storage Cheat Sheet). bcrypt
  uses only the first 72 bytes of its input, so cap the length or handle longer input deliberately.
- Don't reveal which accounts exist. Login says "wrong email or password" either way, and an unknown email still runs
  a dummy hash compare so the timing matches. Registration always answers "we sent you an email" and emails the address
  either way (an existing account gets "someone tried to sign up with this address"). Reset answers "if an account
  exists, we sent a link".
- Slow down guessing: count failed logins per account (attackers rotate IP addresses) and per IP, and answer with
  growing delays (for example one second, doubling) rather than a long hard lockout, which lets anyone lock a victim
  out. Keep password reset working for a throttled account.
- Server-side sessions: a random session id in a cookie that is `HttpOnly`, `Secure` and `SameSite=Lax` or `Strict`.
  Issue a new id at login, and delete the session on the server at logout and on a password change.
- Tokens: short-lived access tokens; refresh tokens that rotate on use and are revoked at logout; a server-side check
  (a token version stored per user) so logout and a password change end every session at once.
- A token in `localStorage` is readable by any script on the page, so one XSS means account takeover. Prefer `HttpOnly`
  cookies; if you keep the token in storage, the sanitizer and the CSP carry the weight.
- Reset, invite and verification tokens: random from a cryptographic source (`crypto.randomBytes`, `crypto.randomInt`,
  Python's `secrets`), single-use, short-lived, stored hashed, and consumed in one atomic statement:
  `UPDATE reset_tokens SET used_at = now() WHERE hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`.
- Counters change the same way, or two parallel requests both pass the check:
  `UPDATE invites SET uses = uses + 1 WHERE code = $1 AND uses < max_uses RETURNING uses`.
- Changing an email or password needs the current password. Verify a new email before it counts, and tell the old address.
- JWTs (RFC 8725): accept only the algorithm you expect, never `none`, and never trust a key or key URL that the token
  itself supplies (`jwk`, `jku`, `x5u`).
  Verify the signature, `exp`, `iss` and `aud`. An HMAC key is at least as long as the hash output (RFC 7518, section
  3.2): 32 random bytes for HS256, 48 for HS384, 64 for HS512. When a service uses several kinds of JWT, give each an
  explicit type so one can't be passed off as another.
- Third-party tokens your app holds for its users (OAuth tokens for another service): encrypt them at rest with
  authenticated encryption such as AES-256-GCM, keep them on the server, ask for the narrowest scopes, send them only
  to that provider's host, and revoke them at the provider when the user disconnects or deletes the account.

## Authorization and access rules

- Deny by default. Every route, server action, RPC, job and admin endpoint checks who is asking and what they may do,
  on the server, on every request. A check on the page does not cover the actions or API calls behind it.
- Scope every query to the user or tenant. An id that exists but belongs to someone else gets 404, like a missing
  record, so the answer doesn't reveal that it exists. Test every new endpoint with a second account.
- Read roles from the database or from a short-lived token you signed, never from values the user can change (their
  own profile, a client-side flag, a hidden form field).
- Return only the fields the client needs (a DTO), never whole rows. Treat route params as user input.
- Admin and support views show aggregates. Looking at one person's records needs an explicit, logged permission.
- Enforce access rules in the database where it has them, otherwise in every query. In Postgres, that is row-level security:
  - `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` in the migration that creates the table, with its policies. A table
    with RLS on and no policy shows no rows to ordinary roles.
  - Superusers and roles with `BYPASSRLS` always skip policies; the table owner does too unless the table has
    `FORCE ROW LEVEL SECURITY`. A backend that connects as such a role is not protected by RLS at all: filter by user
    or tenant in every query, and keep RLS as the second layer for connections that use the user's own role.
  - A policy `USING (true)` isolates nothing. A config that falls back to a privileged login when the app's own
    credentials are missing fails open.
  - By default a view reads its tables with the view owner's rights and RLS, not the caller's; if the owner bypasses
    RLS, everyone who reads the view does too. Create views with `security_invoker = true` (Postgres 15 and later)
    when they should respect the caller's policies. `SECURITY DEFINER` functions run as their owner: set a fixed
    `search_path` and check the caller inside.
- Search indexes and vector stores shared by tenants: filter by tenant before ranking, never after.

## Input, injection and output

- Parameterized queries or a query builder only. Never build SQL, raw ORM queries or the filter syntax of a REST query
  API by pasting user input: a crafted value can widen the filter past the user's scope.
- In `LIKE` and `ILIKE` patterns, escape `%`, `_` and `\` in user input.
- Validate every body, param, query and header you use with a schema (zod, pydantic, JSON Schema). Cap string
  lengths and array sizes, and clamp numbers on the server.
- HTML: frameworks escape by default, and the escape hatches (`innerHTML`, `dangerouslySetInnerHTML`, `v-html`) are
  where XSS lives. Put outside HTML through an allowlist sanitizer (DOMPurify, for example) first.
- Links from outside content: parse with `new URL()` and allow only `http:`, `https:` and `mailto:` on the parsed
  `protocol`. The URL parser removes tabs and newlines anywhere in the string and trims leading control characters,
  so a check on the raw text misses `java\tscript:`.
- CSP: `script-src` with nonces or hashes (no `'unsafe-inline'`, no `'unsafe-eval'`), `object-src 'none'`,
  `base-uri 'none'`, and `frame-ancestors 'none'` or `'self'`. Some frameworks need inline bootstrap scripts; a
  nonce-based CSP is the way there, not dropping the policy.
- Commands: `execFile` or `spawn` with an argument array (`subprocess.run([...])` in Python), never a shell string.
- Paths from users: resolve them and check the result stays inside the intended folder; refuse `..` and absolute paths.
- Never deserialize untrusted data with a format that can run code (Python `pickle`, PHP `unserialize`, Java serialization).

## SSRF (server-side request forgery)

Every server-side request to a URL that came from a user, an integration or a config goes through one guard
(OWASP SSRF Prevention Cheat Sheet; SSRF is part of A01 in the OWASP Top 10:2025):
- An allowlist of hosts when you can. Otherwise: `http` and `https` only; resolve the name and refuse loopback,
  private, link-local (including the cloud metadata address `169.254.169.254`), unique-local and unspecified
  addresses, after decoding IPv4-mapped IPv6 forms such as `::ffff:7f00:1`.
- Connect to the IP you checked (DNS pinning), so a second lookup can't return a different address (DNS rebinding).
- No automatic redirects. Follow a few by hand and check each hop like the first.
- A response size cap, a timeout, and refusal of content types you don't expect.
- Credentials (a bearer token) go only to the exact host they belong to, never to a redirect target on another host.

## File uploads

- Cap the size before parsing. Parsers for PDFs, images and archives get memory and time limits: a hostile file can
  exhaust a process that also serves your API.
- Allowlist the extension and check the file signature (magic bytes). Archives: refuse entries with `..` or absolute
  paths (zip slip) and cap the unpacked size (zip bombs).
- Store under random names outside the web root, or on a separate domain. Serve with `Content-Disposition: attachment`,
  a sanitized file name and `X-Content-Type-Options: nosniff`. Never serve uploaded HTML or SVG inline from your origin.

## CSRF and CORS

- State changes only through POST, PUT, PATCH or DELETE, with `SameSite` cookies plus a CSRF token or an `Origin`
  check (OWASP CSRF Prevention Cheat Sheet).
- Framework server actions are public POST endpoints that anyone can call directly. In Next.js, for example, they
  compare `Origin` with `Host`; behind a proxy, list it in `serverActions.allowedOrigins` rather than weakening the check.
- CORS: an exact list of origins. Never reflect any `Origin` back with credentials allowed.

## Errors, headers and deploys

- The client gets a generic message and an error code; the stack trace and database text go to the server log.
  Map internal errors to the right status code, and let errors fail closed.
- A public health endpoint answers "ok". Anything more detailed sits behind authentication.
- Set the standard security headers and HSTS on HTTPS sites (in Express, for example, `helmet()` does most of it).
- Behind a load balancer or reverse proxy, tell the framework how many proxies to trust (in Express, `trust proxy`),
  so rate limits see the client's IP and not the proxy's, and a client can't fake its IP with a header.
- After a deploy, check the live result (headers, CSP, the assets that load), not only a 200.

## Rate limits and cost

- Per user, per IP on auth routes, per hour on expensive calls (AI, outgoing email, paid APIs). Work done in background
  jobs, retries, and jobs that fan out into many calls counts against the same caps, or a loop gets around them.

## OWASP Top 10:2025, what to check

| ID | Category | What to check |
|----|----------|---------------|
| A01 | Broken Access Control | server-side checks everywhere, tenant scope on every query, 404 for out-of-scope ids, second-account tests, SSRF guard |
| A02 | Security Misconfiguration | controls that switch off when config is missing, debug output, open CORS, a talkative health endpoint, no CSP |
| A03 | Software Supply Chain Failures | lockfiles, reviewed install scripts, typosquats, stale frameworks, audits |
| A04 | Cryptographic Failures | tokens at rest unencrypted, encryption without authentication, short or guessable secrets |
| A05 | Injection | SQL and filter strings, `LIKE` wildcards, XSS from outside HTML, shell strings, prompt injection |
| A06 | Insecure Design | content reused across users without provenance, shared long-lived credentials, missing limits |
| A07 | Authentication Failures | lockout races, account enumeration, email change without re-authentication, logout that doesn't revoke |
| A08 | Software or Data Integrity Failures | unsigned updates, poisoned shared content, migrations edited after they were applied |
| A09 | Security Logging and Alerting Failures | no audit trail for admin actions, personal data in logs, no alerts on spend or auth spikes |
| A10 | Mishandling of Exceptional Conditions | errors that fail open, wrong status codes, races in token refresh |
