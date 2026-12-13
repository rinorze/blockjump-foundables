# Review matrix

## Current checks

- React Router and FastAPI share 40 URL patterns for 39 React pages. Both receipt URLs use the same verification page. Every pattern passed direct GET and HEAD checks. Chrome covered old bookmarks, back and forward navigation, signing in from a protected link, refreshing that record and refusing unauthorized access to the audit page.
- Concurrent live runs exposed missing receipts when separate workers used the same DCAP.Web instance. The local and review workers now serialize registration and verification through a shared SQLite lock in the ignored local directory. The live Chrome workflow and Python suite passed together after the change. All cooperating workers must share this directory. External Registry clients do not participate in the lock.
- After recovery from disk exhaustion, the standalone verifier checked all 15 local records and 23 HTTPS review records. Interrupted QA receipts were archived separately. A new synthetic Chrome run independently matched all 12 exported records. The sign-in and receipt checks used the replacement temporary HTTPS host.

- Seventeen Python checks passed with TEST_LIVE and TEST_REPLAY enabled. Coverage includes the Registry connection and RPC failing separately, role restrictions, scoped intake, duplicate and stale changes, invitation reuse and expiry, scoped office management, personal notifications, owner assignment, revocation and restart.
- Chrome created a fresh person and case through the interface, assigned an officer, issued two distinct certificates, made one unrelated and two dependent decisions, created a linked resident, added evidence, handled contradictory information and a correction request, corrected the source, checked the replacement independently and recorded two acknowledgements and two reassessments. Chrome checked the historical copy, tampering, resident appeal after archival, notes, verifier removal, office creation, account disable and reactivation and manager onboarding. All 12 records in the evidence package matched in the standalone verifier. The browser also renewed and revoked a separate certificate. Windows logged connection reset warnings on rapid reloads during the local run. Browser assertions and all application checks finished successfully.
- The online run used Chrome via the temporary HTTPS hostname. It created a separate case, independently verified the new record, obtained two decisions, corrected the source, opened the graph, recorded two receipts and two different outcomes, tested the old version and a tampered copy, resolved the case, confirmed resident isolation and signed out. Anonymous reads and unauthorized writes were rejected. A new browser session after restarting the application and Compose confirmed the saved case, blocked privileged and wrong-origin changes, checked a QR-linked historical receipt and file import, and exercised a changed and malformed receipt. The QR link was tested directly, without a physical phone camera.
- The local and review SQLite integrity and foreign key checks passed. Following a graceful Registry and Anvil stop and restart, all 15 local and 23 review records matched their version-specific Registry and direct contract reads. These are observed test counts, never inputs to the interface.
- Chrome and axe exercised 32 routes at 390, 820 and 1440 px. Additional checks covered the fixed rail, mobile menu, English and Albanian, search, pagination, verification, dialogs and screenshots. Automated WCAG 2.0/2.1 A and AA checks cannot certify accessibility.
- Added a review queue with stage counts, an interactive multi-level dependency view, person and organization profiles, single-alert read state, scoped invitations, named assignment, registry exploration, access history, a citizen checklist and a bilingual public library. The public product tour uses captured fictional screens. Its explanatory eight-step sequence is explicitly illustrative. Real verification uses the Registry.
- Direct impact follows the current decision's basis entry ID at the time a source is replaced. A prior decision and its outcome remain linked. Evidence links, earlier decisions and the same resident alone do not trigger impact. The graph distinguishes the prior certificate, current replacement, affected decisions, office responses and other sources. Unrelated branches are context. Pending acknowledgement and pending reassessment are separate filters. An independent check is displayed separately from each officer's mandatory check.
- The product uses hash links, tabs, panels and dialogs. One organization per account, fixed certificate and permission rules, in-app alerts, no automatic password recovery or email delivery. Administration is local only. A document upload creates a fingerprint and statement, without remote storage of the file. The data, institutions, visits and service integrations are fictional. The issuer signer is shared on a development chain. No automatic benefit decisions, real agency connection, production security certification or guaranteed uptime.

## Design notes

The blue visual system uses navy navigation, cobalt actions, status text and a certificate engraving. A fixed rail collapses to icons and scrolls without a visible scrollbar on short screens. The site footer groups product, audience, resource and organization links. The workspace pairs current work with its supporting records. Filters link to scoped results. The phone graph includes large selectable rows, and the receipt check keeps technical data in a disclosure.

[Linear](https://linear.app/) and [Attio](https://attio.com/) informed the work queues. [Stripe](https://stripe.com/) and [Vercel](https://vercel.com/) informed the technical views. [GOV.UK task lists](https://design-system.service.gov.uk/components/task-list/) informed the resident checklist. [React Flow](https://reactflow.dev/) and [Palantir Object Explorer](https://www.palantir.com/docs/foundry/object-explorer/overview) informed the selection and relationship controls. The small graph uses native SVG and HTML controls. Local fonts and bundled icons keep the client independent of hosted assets.

## Starting point at d861d77

Prior regression runs are recorded in Functional-audit.md. Scope includes the Foundables, certification, tools, reference and product prompts. Product pages use hash navigation, tabs and dialogs.

|Capability|Before this pass|Acceptance check|
|---|---|---|
|Opportunity assessment, Challenge 1, pilot|Implemented and tested|Separate existing public services and pilot claims|
|SQLite migrations, dynamic intake and assignments, evidence, appeal, finding, priority, archive, reopening|Implemented and tested|New fictional resident and end-to-end Chrome lifecycle|
|Officer assignment by name|Missing|Restrict to enabled owner members|
|Tenancy and accounts|Partial|Invitation redemption, organization-scoped administration, security history|
|Authentication, disable and session revocation|Implemented and tested|Check disabled sessions, failed logins, new credentials|
|Anchoring, history, expiry, revocation, tampering, direct contract read, evidence CLI|Implemented and tested|Verify historical index zero and latest after restart|
|Exact-basis task, receipt, reassessment, resolve, dispute|Implemented and tested|Include independent non-affected decision in same browser run|
|New officer joining after an undelivered review|Implemented but untested|Check delivery and backfill|
|Inbox, case relationships, profile and record directory|Partial|Read one, search, filters, deep links, permissions|
|Graph, analytics, comparison|Partial|Pan, zoom, fit, version selection, distinguish context from direct reliance|
|Bilingual access, onboarding, site, trust, developer and resident guidance|Partial|Keyboard, mobile, new public routes, masked receipt, human-readable verification|
|Isolated hosted review and recovery|Missing|Dedicated HTTPS origin and synthetic database, test restart and controls|
|Independent government signing, eKosova access, real personal data, Serbian, outbound email, adjustable policy engine|Intentionally deferred|No official claims|
|Report, slides, video, collaborator and submission actions|Intentionally deferred|Preserve drafts|
