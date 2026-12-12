# Reconcile engineering notes

## Main changes

The previous implementation is available at commit 6478c97. The default branch originally ended at the README commit e4c5c6e. Application source was local. The new version uses its own database. The legacy screenshots, walkthrough and Registry fixture result predate this interface.

The API reads the user from a server-side session and derives case visibility from office assignments or the linked resident. An administrator may assign offices but cannot issue a certificate. An office can only issue its assigned certificate types. The original issuing office controls later versions. Every case mutation checks its revision and an idempotency key before changing state.

One current decision cites one exact evidence version. A correction, revocation or renewal opens a task for each current decision with that basis. Those tasks gate further versions and case closure. The issuer cannot acknowledge for another office. Each affected office checks the replacement, records a separate receipt and then reassesses. Reassessment updates the decision's TAR and links the old decision, the new evidence and the receipt. Withdrawing reliance removes the active basis. Open discrepancies block new decisions and restrict reassessment. Corrections can close a selected correction request. A separate finding is required for an appeal or identity conflict. Review history remains visible. Earlier tasks created before delivery tracking show assignment only.

A file hash can be compared on the resident's timeline or on a certificate citing that evidence. The application cannot recover the file. The private evidence package contains the anchored records and their cited evidence. Internal notes, uncited statements and inbox events are outside the Registry proof. The public receipt exposes the TAR, version and blinded commitment. A checker still needs the actual evidence to confirm document contents.

## Earlier verification at 775f7a1

See the [current functional audit](Functional-audit.md) for the latest review.

- TypeScript check and esbuild succeeded. The minified local JavaScript was about 263 kB before compression.
- Nine domain and API tests passed including the local live Registry. Tests covered read and write permissions, account disablement, invalid input privacy, expiry, renewal, revocation, tampering, duplicate requests, stale revisions, mismatches, appeal isolation and a deliberately unreachable RPC endpoint. A separate replay test generated two independent five-case databases, restarted the app and compared all eight persisted versions.
- Chrome created a new resident, account and case. A civil officer issued a certificate. A separate verifier checked it, changed a copy and observed the mismatch. Pension and social services relied on v1. A resident submitted supporting evidence and requested correction. A health notice triggered a finding. The corrected v2 affected two offices. Each office acknowledged and reassessed. Chrome compared correct and changed file bytes, verified historical v1, archived the case and reopened it on appeal. The standalone verifier checked all ten exported entries against DCAP.Web and contract storage. Tests used a separate database on the existing local chain.
- Chrome checked 13 routes at 390, 820 and 1440 pixels. All 39 axe scans returned no violations for the configured WCAG 2.0 and 2.1 A/AA rules. No horizontal overflow was detected in those layouts. The Albanian setting persisted after reload. Original authored case text and organization names remain in their source language. These automated checks do not replace assistive technology or user testing.
- A single local Chrome DevTools sample measured approximately 720 ms to the load event, including about 80 ms of script execution. Treat this as a workstation observation. It is not a load test.

## Interface decisions

[Linear](https://linear.app/), [Attio](https://attio.com/) and [Stripe](https://stripe.com/) informed the compact navigation, table hierarchy and separation of status from actions. [GOV.UK](https://design-system.service.gov.uk/) informed visible labels, explicit confirmation and plain-language outcomes. [React Flow](https://reactflow.dev/) informed the dependency explorer. The small direct graph uses ordinary buttons and a selector for keyboard and narrow-screen access. The dashboard counts come from visible cases and records. An initial visual pass showed a misleading zero for civil reviewers and a graph starting on the newest notice. The counter now includes open discrepancies and pending tasks. The graph initially focuses on the source used by decisions.

## Known operating limits

Single-machine test chain, local accounts, one worker and bounded fictional datasets. The public example is an illustration of the seeded v1 to v2 transition. Its proof is checked on demand. A matching commitment alone cannot establish official issuer authority. Administrative access, backups, audit retention, monitoring and key custody all require independent assessment for any institutional use. No pilot partners or legal approvals are assumed.
