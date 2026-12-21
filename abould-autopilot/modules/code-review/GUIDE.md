---
name: "abould-code-review"
description: "Use when asked to review, audit or check the code of a client project or repository for Abould. Produces a 12-area checklist review with evidence-backed findings as a branded Abould PDF per platform."
---

# Abould code review

A static review of one or more repositories, delivered as one branded PDF per platform (frontend + backend of the same product go in one report). Work through to the end without asking for a prompt at each step; report in chat when all PDFs are done.

## 1. Before reading code

1. Find the project's own rules first: project docs or notes (prod-safety, deploy, migration, business rules, role and UI rules), README, CONTRIBUTING, CLAUDE.md. These rules outrank generic practice, and a breach of them is a finding.
2. Combine them with standard practice from the OWASP Code Review Guide and Google's engineering review guidelines.
3. Get the code. If the repos are private and not reachable from the shell, list them through the user's signed-in browser and give the user one `git clone` command to run; verify the clones afterwards.
4. For each repo record: name, HEAD short commit, last commit date, commit count, source file count. An empty repo is reported as empty, not skipped silently.

## 2. The 12-area checklist

Every report opens with this table. Areas 1 to 5 are mandatory: a Fail there blocks a release.

| # | Area | What it covers |
|---|------|----------------|
| 1 | Production data safety and secrets | No writes to production while testing, no secrets in git, backups before data scripts |
| 2 | Database and migrations | Migrate-deploy only, read every migration, no destructive commands |
| 3 | Auth and sessions | Token signing, expiry, refresh, logout, 2FA, service-to-service secrets |
| 4 | Business-rule correctness | The client's domain rules behave as specified |
| 5 | Roles, permissions and tenant isolation | Checks enforced on the server; one company can never reach another's data |
| 6 | Security | Input validation, injection, uploads, CORS, rate limits, dependency vulnerabilities |
| 7 | Backend and frontend together | API and UI agree; app-visible changes are communicated |
| 8 | Testing | Tests exist, run in CI, cover toggle states and edge cases |
| 9 | Performance and lists | No hard caps, no queries in loops, pagination and search on long lists |
| 10 | UI consistency | Modals not browser alerts, consistent forms, names not IDs |
| 11 | Code quality | No dead code or stray logs, small files, errors handled, config from environment |
| 12 | Process | CI gate, safe deploy, clean repository, docs match the code |

Status for each area: **Pass**, **Needs attention**, **Fail**, **Partly reviewed** (read only, needs a hands-on test), or **Not applicable** (for example, migrations in a mobile app). Each row gets one or two sentences on what was found, pointing at finding IDs.

## 3. How to review each repo

Run scans first, then read the files the scans point at. Never judge from a grep hit alone.

- **Secrets and tracked files:** `git ls-files` for .env, credential, key, certificate and dump files; grep for connection strings with passwords, API keys, private keys, tokens. Check whether a hit is real or a localhost, dummy or placeholder value.
- **Destructive scripts:** reset, drop, truncate, seed and migration scripts; check what guards stop them running against production.
- **Auth:** how tokens are signed, verified, stored, refreshed and revoked; lifetimes; shared secrets between services; default or fallback secrets in code.
- **Tenant isolation:** whether every query is scoped by the tenant ID from the token, not from the request body or URL.
- **Input and output:** raw SQL, unvalidated bodies, file upload handling, CORS, rate limiting, error responses that leak internals.
- **Dependencies:** `npm audit` (or the ecosystem's equivalent). If the toolchain is not available, say the scan was not run; do not guess.
- **Tests and CI:** count test files against source files, look for workflow files, check what gates a merge or a release.
- **Quality signals:** largest files, empty catch blocks, console/log calls, TODOs, stray files, hard-coded URLs and environment switches.
- **Mobile apps additionally:** default API target and build flavors, token storage, logging of tokens, release signing and obfuscation, platform permissions, API key restrictions, direct backend access (for example Firestore) and the rules protecting it.

To answer "who added this", use `git log --follow`, `git log -S"<string>"` and `git blame -e`. State that git shows whose login made the commit, not who typed the line.

## 4. Findings

Each finding has: ID (platform letter + number, such as H-03), severity, short title, **Where** (file and line), **Issue** (what it is and what can go wrong, in plain words), **Fix** (a concrete action).

- **Critical:** real secret exposed, data loss possible, or one tenant can reach another's data.
- **High:** likely to cause a production incident or a breach of a project rule.
- **Medium:** real weakness with limited reach or needing other conditions.
- **Low:** hygiene and maintainability.

Rules:
- Never print secret values, passwords, keys or tokens in the report or in chat. Name the file and line, and mask the value.
- Separate what was verified from what was inferred. If something can only be confirmed outside the code (deployed rules, cloud key restrictions), say so and make checking it the first action.
- Do not inflate severity. Test cards, dummy URLs and client-side keys that are meant to ship are not critical; say what the real risk is.
- Give an honest verdict, including what is done well. No padding and no softening.

## 5. Report structure

1. **Cover:** Abould wordmark, "Code Review Report", platform name, client, review date.
2. **Overall result:** verdict in three or four sentences; count tiles for Critical, High, Medium, Low; table of repositories reviewed (name, commit, last commit, size); fix order (Today / This week / This sprint / Planned).
3. **Review checklist and result:** the 12-area table with status pills.
4. **What is working well:** bullets.
5. **Findings at a glance:** ID, severity pill, title.
6. **Findings in detail:** one block per finding with Where, Issue, Fix.

State the limits of the review in the report: static reading only, what was not run, what was not scanned.

## 6. PDF format

Deliver PDF only, never Word. Build with reportlab (load the pdf skill first), A4, Helvetica, Courier for file paths.

Abould brand colours:
- Primary green `#1C8A6A` (cover band, headings, table headers, Pass)
- Secondary gold `#DEA200` (rule under headers)
- Text `#121212`, muted `#737373`, lines `#E3E3E3`, tint `#EEF7F4`, page `#FEFEFE`
- Severity: Critical `#B42318`, High `#C4500A`, Medium `#9A7400`, Low `#4A6FA5`

Every later page has a green header bar with "Abould" and "Code Review | <platform>", and a footer "Confidential. Prepared by Abould for <client>." with the page number.

Keep the findings in a data file and the layout in a separate builder so every platform's report is identical in format. Name files `<Client>_<Platform>_Code_Review.pdf`.

## 7. Finish

1. Render the first pages to an image and look at them before delivering.
2. Save the PDFs to a `code-review-reports/` folder in the project folder on the user's computer when one is connected, and send them in chat.
3. Final chat message: counts by severity per platform, the two or three findings that matter most, what was not covered, and the first action to take. Reply in English.