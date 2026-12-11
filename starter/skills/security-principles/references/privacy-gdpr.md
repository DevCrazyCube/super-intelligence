# Personal data under the GDPR

Not legal advice. This is what a developer can act on when an app handles personal data of people in the EU or EEA,
summarised from the GDPR itself (Regulation (EU) 2016/679; articles cited below). Other jurisdictions have their own
laws: check which apply before you rely on this alone.

## Roles

- **Controller:** decides why and how personal data is processed (Art. 4(7)).
- **Processor:** processes personal data on behalf of a controller (Art. 4(8)).
- One organisation can be both: a processor for the data its business customers put into the product, and the
  controller for its own website, sign-ups and customer accounts. Write down the role per data set; contracts,
  privacy notices and the breach steps follow from it. Never claim a role, contract or certification you don't have.

## If you are a processor (Art. 28)

- Process only on the controller's documented instructions (28(3)(a)). No new use of the data on your own initiative,
  such as training a model, analytics or marketing.
- Everyone with access is bound to confidentiality (b), and the security fits the risk (c, Art. 32: encryption,
  pseudonymisation where possible, the ability to restore after an incident, regular testing).
- Sub-processors (hosting, database, email, error tracking, an AI vendor) need the controller's prior written
  authorisation (28(2)). Under a general authorisation, tell the controller before adding or replacing one, so they
  can object. Pass the same duties on to the sub-processor (28(4)).
- Help the controller with requests from data subjects (e), and with security, breach notification and DPIAs (f).
- At the end of the contract, delete or return the data, as the controller chooses (g).
- Give the controller the information needed to show compliance, and allow audits (h). Keep a record of processing
  per controller (Art. 30(2)).

## Principles in code (Art. 5 and 25)

- Art. 5(1): lawful, fair and transparent; a specified purpose; the minimum data needed; accurate; kept no longer than
  needed; secure. Art. 5(2): you must be able to show all of it.
- Art. 25, data protection by design and by default: the default settings collect, show and share the least.
- In practice:
  - Logs and error trackers carry an account id and a role, never an email or a name. Redact by field name, and
    make the types forbid the fields that must not be sent.
  - Opt-in flags (sharing, analytics) fail closed: an unknown value means no.
  - Admin and support views show aggregates; one person's records need an explicit, logged permission.
  - Prompts sent to an AI vendor carry the content needed, not the person's identity, where the task allows.
  - Know where every vendor stores data. Transfers outside the EEA need a basis under Chapter V (Art. 44 to 49).

## Rights of the people in your data (Art. 15 to 21) and automated decisions (Art. 22)

- Access (15), rectification (16), erasure (17), restriction (18), portability (20), objection (21). Build export and
  delete paths early. Answer without undue delay and within one month; complex cases can be extended (Art. 12(3)).
- Art. 22: a decision based solely on automated processing, profiling included, that has legal or similarly
  significant effects on a person is allowed only in the cases Art. 22(2) lists, and in most of those the person can ask
  for a human to review it and can contest it (22(3)). An AI feature that decides about people needs this path.
- Account deletion cascades through every table and revokes tokens held for other services. Deleted data stays in
  backups until they expire: state the backup and log retention in the privacy notice, and check that your hosting
  plan really keeps them for that long and no longer.

## Children and special categories

- Art. 8(1): where a service offered directly to a child relies on consent, the child's own consent counts from 16;
  below that, a parent must consent. Member states may set a lower age, not below 13, so the age differs per country.
- Recital 38: children's data merits specific protection, in particular for marketing and for building profiles. Don't
  profile children or target them with ads.
- Special categories (Art. 9: health, religion, ethnic origin, political opinions, union membership, genetic and
  biometric data, sex life or orientation) are prohibited by default and allowed only under the exceptions in Art. 9(2).
  Avoid collecting them; if you must, they need their own basis and stronger protection.

## Retention

- Every new table or field gets a purpose, a retention period and a cleanup job that enforces it.
- Easy to forget: used reset tokens, failed jobs, audit trails, email send logs, inactive accounts, waitlists,
  uploaded files, and everything that belongs to a customer after their contract ends.

## DPIA (Art. 35)

- Required before processing that is likely to result in a high risk. Art. 35(3) names three cases: systematic and
  extensive evaluation of people, including profiling, with legal or similarly significant effects; large-scale
  processing of special categories; and large-scale systematic monitoring of a publicly accessible area. Each
  supervisory authority also publishes a list of processing that always needs one (35(4)).
- Children, new technology such as AI, and large-scale monitoring of behaviour all push towards needing one.
- The controller carries out the DPIA; a processor supplies the facts (28(3)(f)). Update it when a data flow, a vendor
  or an AI use changes.

## Breach clock

A personal data breach is a breach of security that leads to the accidental or unlawful destruction, loss, alteration,
unauthorised disclosure of, or access to personal data (Art. 4(12)). Leaked access tokens, an email with personal data
sent to the wrong person, and a tenancy bug that showed one user another user's records are all breaches.

| Who | Duty | Deadline |
|-----|------|----------|
| Processor | tell the controller, with what is known so far; more can follow | without undue delay (Art. 33(2)); contracts often set a number of hours |
| Controller | notify the supervisory authority, unless the breach is unlikely to result in a risk to people | within 72 hours of becoming aware (Art. 33(1)); give reasons if later; details may follow in phases (33(4)) |
| Controller | tell the people affected when the risk to them is high | without undue delay (Art. 34) |
| Controller | document every breach: the facts, its effects and the remedial action, also when it was not reported | always (Art. 33(5)) |

Plan this before it happens: who decides, who is told, where the register lives. Never put the leaked data itself or
a leaked secret into the incident notes.

## AI output (EU AI Act)

Article 50 of the AI Act (Regulation (EU) 2024/1689) sets transparency duties: people must be told when they are
interacting with an AI system, and providers of systems that generate synthetic text, images, audio or video must mark
the output as artificially generated in a machine-readable way. Check which duties apply to your product, and from when.

## Claims must match the code

- When a data flow changes, update the privacy notice, the security page and the records of processing in the same task.
- Check the code before claiming anything in a privacy notice, a security questionnaire or a sales document. Don't
  claim customers, certifications, audits or features you don't have.
- Publish `/.well-known/security.txt` (RFC 9116). `Contact` and `Expires` are required, and `Expires` should be less
  than a year ahead: renew it before it lapses.
