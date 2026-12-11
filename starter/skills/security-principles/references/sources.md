# Sources

The skill only summarises these: read the source for the exact wording before you rely on a detail. Links were
checked in December 2026; standards and docs move, so check the current version when it matters.

## Standards and guidance

- OWASP Top 10:2025 (A01 Broken Access Control to A10 Mishandling of Exceptional Conditions): https://owasp.org/Top10/2025/
  (it redirects to top10.owasp.org/2025/)
- OWASP A01:2025 Broken Access Control, which now includes SSRF (CWE-918):
  https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control/ and https://cwe.mitre.org/data/definitions/918.html
- OWASP Top 10 for LLM Applications 2025 (LLM01 to LLM10): https://genai.owasp.org/llm-top-10/
- OWASP LLM01:2025 Prompt Injection (unclear whether fool-proof prevention exists; mitigations):
  https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- OWASP Top 10 for Agentic Applications 2026 (ASI01 to ASI10): the list at https://genai.owasp.org/top-10-for-agentic-applications-2026/
  and the document at https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/
- OWASP Secrets Management Cheat Sheet (revoke and rotate exposed secrets; rewriting history has its own problems):
  https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html
- OWASP Password Storage Cheat Sheet (Argon2id with at least 19 MiB of memory, 2 iterations and parallelism 1; scrypt
  if Argon2id is missing; bcrypt for legacy systems and its 72-byte input limit):
  https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP Authentication Cheat Sheet (password length, generic responses for login, registration and reset, account
  lockout and its denial-of-service risk, exponential lockout): https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- NIST SP 800-63B-4 (passwords at least 15 characters as a single factor and at least 8 within MFA, a maximum of at
  least 64 allowed, no other composition rules, a blocklist of common and compromised passwords):
  https://pages.nist.gov/800-63-4/sp800-63b.html
- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- OWASP Cross-Site Request Forgery Prevention Cheat Sheet:
  https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP Query Parameterization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html
- OWASP Content Security Policy Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- OWASP Server-Side Request Forgery Prevention Cheat Sheet (no redirects, pin the validated IP, IPv6-mapped forms):
  https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- RFC 8725, JSON Web Token Best Current Practices (algorithm verification, `iss` and `aud` validation, explicit typing):
  https://www.rfc-editor.org/rfc/rfc8725
- RFC 7518, JSON Web Algorithms, section 3.2 (an HS256 key is at least 256 bits): https://www.rfc-editor.org/rfc/rfc7518
- RFC 9116, security.txt (`Contact` and `Expires` required, `Expires` less than a year ahead, served under
  `/.well-known/`): https://www.rfc-editor.org/rfc/rfc9116
- WHATWG URL Standard (the parser removes ASCII tabs and newlines and trims leading and trailing control characters
  and spaces): https://url.spec.whatwg.org/

## Platforms and tools

- Electron security checklist (20 items; Node.js integration off by default since 5, context isolation since 12,
  sandbox since 20; CSP through a `<meta>` tag for `file://`; validate the IPC sender; `shell.openExternal`):
  https://www.electronjs.org/docs/latest/tutorial/security
- Electron fuses (`runAsNode`, `nodeOptions`, `nodeCliInspect`, `embeddedAsarIntegrityValidation`,
  `onlyLoadAppFromAsar`, `grantFileProtocolExtraPrivileges`): https://www.electronjs.org/docs/latest/tutorial/fuses
- PostgreSQL row security policies (default deny without a policy, `BYPASSRLS`, `FORCE ROW LEVEL SECURITY`):
  https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- PostgreSQL `CREATE VIEW` (`security_invoker`): https://www.postgresql.org/docs/current/sql-createview.html
- PostgreSQL `CREATE FUNCTION` (writing `SECURITY DEFINER` functions safely, `search_path`):
  https://www.postgresql.org/docs/current/sql-createfunction.html
- Next.js data security (Server Actions are reachable by direct POST, the `Origin` and `Host` check,
  `serverActions.allowedOrigins`, `NEXT_PUBLIC_` variables reach the client): https://nextjs.org/docs/app/guides/data-security
- npm v12 `install-scripts` (dependency install scripts blocked unless `allowScripts` lists them; `ls`, `approve`,
  `deny`, `prune`; approvals pinned to the reviewed version by default): https://docs.npmjs.com/cli/v12/commands/npm-install-scripts
- npm config, `ignore-scripts` (skip lifecycle scripts on older npm): https://docs.npmjs.com/cli/v12/using-npm/config
- GitHub changelog, npm v12 breaking changes (`allowScripts` off by default, including node-gyp builds; `--allow-git`
  and `--allow-remote` default to none): https://github.blog/changelog/2026-06-24-upcoming-breaking-changes-for-npm-v12/
- GitHub push protection: https://docs.github.com/en/code-security/concepts/secret-security/push-protection
- curl manual (`-H @filename` reads headers from a file, `@-` from stdin): https://curl.se/docs/manpage.html

## Law

- GDPR, Regulation (EU) 2016/679, official text: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32016R0679
  Used: Art. 4(7), 4(8) and 4(12) definitions; Art. 5 principles; Art. 8(1) a child's consent from 16, member states
  may go as low as 13; Art. 9 special categories; Art. 12(3) one month to answer; Art. 15 to 21 rights; Art. 22 automated decisions; Art. 25 by
  design and by default; Art. 28 processor duties; Art. 30(2) processor records; Art. 32 security; Art. 33 and 34
  breach notification; Art. 35 DPIA; Chapter V transfers; Recital 38 children.
- EDPB data protection guide for small business, data breaches (a processor notifies the controller without undue
  delay; the controller notifies the authority): https://www.edpb.europa.eu/sme/assess-the-risks/data-breaches_en
- EU AI Act, Regulation (EU) 2024/1689, Art. 50 transparency obligations: https://eur-lex.europa.eu/eli/reg/2024/1689/oj
