# Functional audit and interface review

Reviewed the authenticated application at 775f7a1 and exercised the changes against isolated SQLite databases and the existing local Compellio stack. The checkpoint remains on codex/reconcile-v2-checkpoint. The local website reads the original Reconcile database. Before adding an optional fictional case, practice.py made a verified SQLite snapshot in the ignored .local directory. No real citizen records or public network writes were involved.

## Findings and changes

|Area|What the audit found|Change or verification|
|---|---|---|
|Public navigation|Mobile navigation disappeared at small widths. The homepage ended after the first example.|Added a responsive menu, workflow, Kosovo example, role guides, trust guide, help centre and verification entry point. The version explorer is explicitly illustrative. The anonymous proof button requires a real opted-in sample.|
|Authentication|Errors could be distant from the form. Passwords could not be inspected. Direct record links lost their destination.|Added accessible reveal and hide controls, inline errors, local provisioning guidance and return to scoped record links. No passwords in the client bundle.|
|Application shell|A sticky rail had a second scroll area and language selection was a toggle.|Desktop navigation uses normal page flow with compact height rules and no independent scroll. On small screens an accessible drawer can still be scrolled when needed, with scrollbars hidden. Native English and Shqip selection persists across refreshes.|
|Overview|The same list mixed work belonging to other offices with the user's own actions.|Added the affected decision graph, role-aware next actions, response counts, and a searchable workspace with Ctrl K. Search operates only on the current session's authorized snapshot.|
|Cases|The previous directory combined priority and status in one mutually exclusive control.|Separated priority and state. Search supports multiple terms with sorting and pagination. Decisions and office notes remain scoped to the file.|
|Certificates|A flat list made it hard to find a resident's exact version or expiry. The version history opened one record at a time.|Linked resident, case, issuer, version, expiry and lifecycle in the directory. Sort by date, resident, issuer or expiry. Compare any two versions of one TAR and isolate changed fields. A new version form previews currently dependent decisions.|
|Reconciliation|Tasks lacked a consolidated view per change. The newest source could hide prior dependencies.|Group by replacement, stage or office. Select a graph branch to inspect its decision. Check original, receipt, reassessment and independent verification separately. Show decisions on different sources outside the review.|
|Institution access|Inviting a verifier worked, but case leads had no way to remove that access.|Case owners or administrators can remove an invited verifier organization, including after archival. Future reads and checks are blocked. Existing evidence and check history remain. Previously downloaded files cannot be recalled.|
|Residents|The resident view had no specific explanation of an outstanding case.|Added a case selector, status explanation, correction guide and route to the resident's own case. Appeals, statements, document digests and case updates use the existing protected operations.|
|Analytics|Office responses and check outcomes had to be reconstructed by hand.|Show the count of affected decisions, receipts and completed reassessments, and mean time to a recorded outcome. No completed outcomes displays a dash. Select a day in a 7, 14 or 30 day window to inspect individual checks.|
|Browser QA|An initial run timed out during export under load. Escape first cleared the native search input and left the dialog open. Three mobile filters clipped their labels.|Increased the automation action timeout, tested export independently, closed search on Escape and route changes, and wrapped controls at small widths.|

## Endpoint and persistence inventory

|Endpoint|Data and authorization reviewed|
|---|---|
|GET /api/health|Database reachability, active environment and mode.|
|GET /api/registry|Rate-limited chain ID, block and Registry availability. Simulation reports only its mode.|
|GET /api/example|Only opted-in synthetic commitments in local live mode. No person, case or private record.|
|POST /api/public|Strict receipt schema, live-only checksum comparison, rate limit. Does not read the case database.|
|POST /api/login|Throttling, password check, disabled users, replacement of old session, HttpOnly cookie and audit entry.|
|POST /api/logout|Session deletion, cookie clearing and a subsequent unauthorized workspace read.|
|GET /api/work|Scoped snapshot of cases, assignments, records, activity, reviews, issues, deliveries, checks and notifications. Admin membership data excludes passwords.|
|POST /api/orgs|Administrator-only unique name and role assignment.|
|POST /api/users|Administrator-only membership, password hashing and required resident linkage for citizen accounts.|
|POST /api/access|Administrator-only account enable or disable. Cannot disable self. Existing sessions are invalidated.|
|POST /api/people|Intake roles create a fictional person with a generated reference.|
|POST /api/cases|Only permitted leads. Validates person, institution and assignments. Writes activity and alerts.|
|POST /api/cases/{id}|Validates visibility, action, actor, revision, state and targets. Handles assignment, sharing, removal, priority, notes, evidence, appeal, request, finding, issue, correction, renewal, revocation, decision, receipt, reassessment, resolve, archive and reopen.|
|POST /api/seen|Marks the current user's alerts as read. Reading a notice does not sign a receipt.|
|POST /api/verify|Checks access before comparing a copy. Writes a check and activity entry. Live verification reads the version, latest TAR, version count and contract checksum at the zero-based index.|

All protected writes use per-account request identifiers. Revision guards and serialized mutations prevent two changes from consuming the same case revision. Live decisions and responses require a successful personal check and a fresh Registry read. A new version finds active decision records whose stored basis is exactly the old entry ID. Withdrawals stop further reliance. An outstanding review blocks another replacement. A second change after reassessment targets the reassessed decision. The database integrity and foreign-key checks passed. The permission matrix is role-based. Arbitrary per-user permission editors and organization deletion are outside this pilot.

## Design references

The design uses editorial typography and the linework of a printed certificate. The interface emphasizes the change, the affected office and the next action. Source Serif 4 and Manrope ship locally, with no external font service. The working design score was 15 using the frontend-design rubric, from 5 for impact, 5 for fit, 4 for feasibility, 4 for performance and 3 for consistency risk. This is a design estimate.

- [Linear views](https://linear.app/docs/custom-views) and [Attio filtering](https://attio.com/help/reference/managing-your-data/views/filter-and-sort-views) informed the focused queues and independent filters.
- [Stripe dashboard search](https://docs.stripe.com/dashboard/search) informed the cross-record search and multi-term matching. [Vercel Geist](https://vercel.com/geist/table) informed table density and tabular digits.
- [Europa site header](https://ec.europa.eu/component-library/eu/components/site-wide/site-header/usage/) informed the language selector. [GOV.UK components](https://design-system.service.gov.uk/components/) informed password visibility and user feedback. [Estonia's data tracker](https://www.ria.ee/en/state-information-system/people-centred-data-exchange/data-tracker) informed the resident-facing activity trail.

## Verification results

- Twelve pytest checks passed, including live writes, exact-version reliance, controlled outages, membership and session checks, two successive source changes and the restart and recovery test.
- The Chrome live run created a new resident, linked a new account, handled a discrepancy and a correction, verified the replacement, collected two independent office receipts and reassessments and reopened the archived case by appeal. It also created a new organization and staff account, disabled and re-enabled access, removed a verifier, assigned a new office, checked internal note isolation, changed priority, renewed and revoked a separate certificate, checked that the revoked record still matched cryptographically, and signed out. The separate verifier matched all ten entries in the exported case package captured before the additional lifecycle exercise.
- Chrome and axe checked 20 routes at 390, 820 and 1440 pixels. All 60 configured WCAG 2.0 and 2.1 A/AA scans reported zero violations. The sidebar was also checked at 1280 × 720, 1366 × 768 and 1024 × 640. Additional browser assertions cover the language dropdown and reload, keyboard search, the mobile menu, authentication errors, combined filters, pagination, the graph selector and field comparison.
- The optional practice case added a real change with two institutional reviews and a third unrelated decision. See the [actual change](../review/screen-impact1440.png) and [comparison](../review/screen-compare1440.png).

## Limits of this audit

Source review and automated checks cover the endpoints, action families and principal positive and negative journeys. They do not exhaust every role, device, timing or input combination. The application still uses a shared local chain signer, one SQLite worker and small authorized snapshots. Only the interface is translated. Entered and signed record text stays as originally authored. Nothing here establishes real issuer authority, legal compliance or production security.
