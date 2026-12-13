# JetaLink data protection assessment (DRAFT, DPIA-style)

**DRAFT. NOT AN APPROVED DPIA. NOT LEGAL ADVICE.** Date: 13 December 2026.

JetaLink Kosovo is a prototype with fictional data and no official status. No Kosovo institution has endorsed, authorised or used it. This document is a working draft to prepare a data protection impact assessment of the kind described in Article 35 of Law No. 06/L-082 on Protection of Personal Data. It has not been reviewed by qualified Kosovo counsel, a data protection officer, or the Information and Privacy Agency. Every legal statement is a candidate that **requires review by qualified Kosovo counsel**. Row IDs (LR-nn) refer to `Legal-register.md`. Article numbers refer to the English Official Gazette text of Law 06/L-082 (OG 6/2019) as read for this draft.

## 1. Processing description

JetaLink lets an issuing institution create an institutional credential for a holder, lets the holder choose which fields to share, and lets a receiving institution check and record what it relied on.

Operations:

1. **Issuance.** An issuer enters credential fields. A second authorised person approves the step (four-eyes, where the profile requires it). The app encrypts field values at rest. A salted SHA-256 commitment of the credential is anchored through the Compellio Registry. Personal data stays off-chain.
2. **Holder storage and view.** The holder sees their credentials and an access history.
3. **Disclosure.** The holder creates an expiring, revocable link that shares chosen fields with one named receiving institution.
4. **Verification.** The receiving institution opens the disclosure, the app recomputes the commitment, checks the anchor and the current status, and the institution records the version it relied on.
5. **Lifecycle events.** Amendment, suspension, reinstatement and revocation, each as a new signed status event, never a deletion.
6. **Correction and misuse requests.** Holders can file them. A data-subject request table exists, but no workflow interface.
7. **Audit.** A hash-chained audit log with signed external checkpoints records actions.

Not present in the prototype: eID integration, qualified signatures or seals (institution seals are development-grade and platform approvals are not qualified signatures), retention schedules, a completed DPIA, a breach-notification workflow, an erasure workflow interface.

## 2. Roles (candidate, to be decided)

| Party | Candidate role | Open point |
|---|---|---|
| Issuing institution (university, VET provider, chamber, civil registry office, hospital) | Controller for the credential data it creates | Whether the issuer's legal mandate covers electronic issuance through a third-party platform (LR-09, LR-13, LR-16, LR-07, LR-14) |
| Operator of JetaLink (not defined; none exists) | Controller or processor, depending on who sets purposes | Public body or private operator; who appoints the DPO (Art. 37 requires one for public authorities) |
| Holder | Data subject; also acts on their own data when sharing | Whether holder action is a legal basis or only a control |
| Receiving institution | Separate controller of what it receives | Its own basis and retention |
| Hosting provider | Processor | Location, contract (Art. 27, 32) |
| Compellio Registry | Processor, joint controller, or independent controller, depending on what it receives and keeps | Whether commitments plus metadata are personal data (section 7) |
| Blockchain node operators | Unknown | Whether they can be controllers or processors at all |

## 3. Data inventory per credential profile

Source: `JetaLink/profiles/credential-types.json`. "Public" is the current per-field classification in the profile: the field may appear in a public verification response. Every other field is private and is disclosed only by the holder to one institution. All profiles also carry holder identity attributes (name and identifier) and issuer, status, version and timestamps, which are not listed in the profile field table; their exact content: Not confirmed in this draft.

| Profile | Field | Type | Current class | Comment |
|---|---|---|---|---|
| higher_education_diploma | programme | string | private | Education data; may reveal faculty or field |
| | level | enum | public | Low sensitivity alone; combined with issuer and date it can single out a person |
| | awarded | date | private | |
| | ects | integer | private | |
| | grade | string | private (optional) | Evaluative data |
| vocational_certificate | qualification | string | private | |
| | nqf_level | integer | public | |
| | hours | integer | private | |
| | completed | date | private | |
| health_professional_licence | profession | enum | public | Profession shows a person's occupation and register membership |
| | scope | string | private | May reveal specialisation; may hint at health domain |
| | register_no | string | private | Identifier in a chamber register that is a public document under Law 04/L-150 Art. 14 (LR-16) |
| civil_status_extract | event | enum | public | **Concern: birth, marriage or death event type as a public field reveals family-life information.** Review the public flag |
| | event_date | date | private | |
| | municipality | string | private | |
| medical_fitness_certificate | purpose | enum | public | **Concern: the purpose of a fitness certificate (for example a work role) may reveal health-related inference.** Review the public flag |
| | fit | boolean | private | **Health data.** Special category (Art. 8(1)) |

Special-category assessment: `fit` is data concerning health. `purpose` could be health-related by inference. `scope` in the licence and the existence of a medical certificate at all may also qualify. Civil-status data are not a special category in Art. 8(1) but are personal and protected by Law 04/L-003 Art. 4 (LR-07). Education grades and diploma data are ordinary personal data.

Other data created by the system: disclosure links and tokens, verification-event logs (who, when, which institution, which fields), access history, audit log entries, request records, user accounts for issuers, approvers and institution staff.

On chain or at the registry: the salted SHA-256 commitment, registry identifiers and anchor metadata. Exact metadata sent to the Compellio Registry and stored by it: Not confirmed in this draft; to be listed from the integration code before any DPIA is signed.

## 4. Purposes

| Purpose | Description |
|---|---|
| P1 | Prove that an institution issued a credential and that it has not been altered (integrity and origin) |
| P2 | Let the holder share chosen facts with a receiving institution |
| P3 | Let the receiving institution record what it relied on, for its own accountability |
| P4 | Show the current status (valid, suspended, revoked, expired) |
| P5 | Accountability and security of the platform (audit, abuse handling) |
| P6 | Handling of correction, misuse and data-subject requests |

Purposes P1 to P4 are distinct from the issuing institution's original purpose of keeping its own records. Compatibility with the original purpose (Art. 5(2)) is to be assessed.

## 5. Candidate lawful bases per operation

Art. 5(1) lists consent (1.1), contract (1.2), legal obligation (1.3), vital interests (1.4), public-interest task or official authority (1.5) and legitimate interests (1.6). Art. 5(1.6) does not apply to processing by public authorities in the performance of their tasks. Consent under Art. 6 must be demonstrable and withdrawable, and consent is not freely given where a service is conditioned on unnecessary data. For public authorities, consent is often not an appropriate basis for core tasks because of the imbalance between the holder and the authority. For special-category data, Art. 8(2) applies in addition (explicit consent, substantial public interest on the basis of legislation, health purposes on the basis of legislation, and others).

All entries below are **candidates that require counsel**.

| Operation | Candidate basis | Notes and risks |
|---|---|---|
| Issuance of the credential record (all profiles) | Art. 5(1.5) public-interest task or official authority of the issuer, if issuance of the electronic credential falls within its mandate; Art. 5(1.3) if a law requires it | The sector laws read for this draft do not explicitly mention issuance through a platform such as JetaLink (LR-09, LR-13, LR-16). Not confirmed that any law requires or authorises it |
| Anchoring of the commitment | Same as issuance; also Art. 5(1.5) | Depends on whether the commitment is personal data (section 7) |
| Holder storage and own access | Art. 5(1.5) or Art. 5(1.2) for a service the holder requests | A private operator may rely on contract |
| Holder-chosen disclosure to one institution | Holder consent under Art. 5(1.1) as a candidate for the disclosure act, subject to the freedom-of-choice test in Art. 6(4); for the receiving institution, its own basis (Art. 5(1.3) or 5(1.5) in most public cases) | Consent may not be a valid basis for the receiving institution if the holder has no real alternative. Consent is also not valid as a lift of the health data prohibition unless it is explicit and the law allows the holder to lift it (Art. 8(2.1)) |
| Public verification of public fields | No basis identified. Candidates: Art. 5(1.5) for registers that the law makes public (for example chambers' licence registers, Law 04/L-150 Art. 14) | Public verification of civil-status or medical fields is not supported by anything read. Treat as off unless counsel decides otherwise |
| Disclosure of health data (`fit`) | Art. 8(2.1) explicit consent, or Art. 8(2.8) health and occupational medicine purposes on the basis of relevant legislation | Needs a specific legal basis check against Law 04/L-125, Law 2004/38 Arts. 19-20 and any work-medicine rules (not read) (LR-14, LR-15) |
| Receiving institution records version relied on | Receiving institution's own basis, normally accountability under Art. 5(1.3) or 5(1.5) | Minimise: record version and hash, not copied fields, unless the receiving institution needs them |
| Status events (suspend, revoke) | Art. 5(1.5) and the administrative procedure law (LR-06) | Must cite the deciding act |
| Audit log and security | Art. 5(1.3) read with Art. 31 (security); Art. 5(1.5) for a public operator | |
| Correction, misuse and data-subject requests | Art. 5(1.3) (legal obligation to handle rights) | |

## 6. Necessity and proportionality

Candidate arguments:

- The commitment-only anchor avoids putting readable personal data on a public or shared ledger (data minimisation, Art. 4, and data protection by design, Art. 24).
- Field-level disclosure to one named institution with an expiry avoids broad sharing. Receiving institutions get only the fields the holder picks.
- Public fields are limited to coarse values.

Open challenges:

- Whether electronic issuance and verification are necessary, given that paper and official channels exist. The less intrusive alternative is the issuer's own verification service without a third-party registry.
- Public flags on `event` (civil status) and `purpose` (medical fitness) are not clearly necessary for P1 to P4. Proposed default: set both to private pending counsel.
- Verification-event logs create a record of who checked whom. Their necessity and retention need a decision.

## 7. Risk register

Scale: likelihood and severity are qualitative (low, medium, high) in this draft and have not been validated.

| ID | Risk | Likelihood | Severity | Current mitigation | Gap |
|---|---|---|---|---|---|
| R1 | **Re-identification through the salted commitment.** If an attacker knows or guesses the field values and gets the salt, they can confirm a credential. Low-entropy fields (a boolean `fit`, an enum `level`, a date) are easy to brute-force if the salt leaks or is weak or shared | Medium | High (health field) | Per-credential salt (to be confirmed in code); commitment only on chain | Salt entropy, storage and per-field versus whole-credential commitment need review. Whether a commitment is still personal data (Art. 3(1.1) and the pseudonymisation definition 3(1.6): additional information kept separately) is a counsel question |
| R2 | **Public identifiers.** Public IDs, credential IDs, registry IDs or issuer identifiers can link credentials of one person across verifications, or allow guessing | Medium | Medium | Not confirmed | Review ID format (random, non-sequential), enumeration protection, rate limits |
| R3 | **TAR or registry metadata.** Metadata held by the registry (timestamps, issuer, type, status) can reveal that a given institution issued a credential of a given type at a time. Exact metadata: Not confirmed | Medium | Medium to high (type `medical_fitness_certificate` or `civil_status_extract` is itself informative) | Commitment only | Decide whether credential type and issuer must appear in anchored metadata; consider batching and type-neutral anchoring |
| R4 | **Verification-event logs.** Who verified whom and when is a profile of the holder's job applications, health checks or civil events. Receiving institutions and the platform each hold such logs | High | Medium | Holder sees access history | Retention, access control, and whether platform operators can read the logs |
| R5 | **Timing and traffic analysis.** An observer of the public ledger can correlate anchoring time with an event (a wedding, a hospital visit) and with a verification a few minutes later | Medium | Medium | None | Batch anchors, delay anchoring, avoid per-event anchoring for sensitive types |
| R6 | **Immutability versus erasure and rectification.** An anchor cannot be deleted (Art. 15, 16, 17 rights; Law 08/L-111) | Certain | Medium | Off-chain data can be deleted; commitment is not readable | Counsel to decide if the commitment is personal data; destroy the salt as a candidate erasure measure; document in the privacy notice |
| R7 | **Development-grade seals mistaken for qualified signatures** | Medium | High (reliance) | UI and documents must state limits | Stronger labelling; qualified seal from a trusted provider (Law 08/L-022 Arts. 38, 41) before legal reliance |
| R8 | **Health data exposure** (field `fit`, purpose) | Low to medium | High | Private by default, field encryption at rest | DPIA and likely prior consultation (Art. 35(3.2), 36); decide whether the profile should exist at all in a pilot |
| R9 | **Disclosure link misuse** (forwarding, leakage, a link opened by a third party) | Medium | Medium | Link bound to one receiving institution, expiring, revocable | Strong institution authentication; no link guessing; single-use options |
| R10 | **Insider access** by platform staff to encrypted fields | Low to medium | High | Field encryption at rest, four-eyes approval, hash-chained audit with signed checkpoints | Key management (who holds keys), separation of duties, break-glass logging |
| R11 | **No retention schedule**, so data lives indefinitely | High | Medium | None | Schedules per profile after counsel (LR-17) |
| R12 | **No breach-notification workflow** (Art. 33: 72 hours to the Agency where feasible; Art. 34: notice to data subjects at high risk) | Medium | High | None | Build runbook and contacts (section 11) |
| R13 | **No data-subject request workflow** (Arts. 14-21; handling within the periods in the law) | High | Medium | Request table, correction and misuse requests | Workflow interface, identity checks, response templates, deadlines |
| R14 | **Wrong or stale status shown at verification** (a revoked credential still accepted, or a valid one rejected) | Medium | High | Status events, receiving institution records version relied on | Clear freshness indicator, offline behaviour, administrative-act citation (LR-06) |
| R15 | **Function creep**: a verifier cross-links credentials of one person across institutions | Medium | Medium | Link bound to one institution | Contractual and technical limits; avoid persistent holder identifiers in verifier view; Law 06/L-082 Art. 86 on linking filing systems should be considered if state registers are ever linked |
| R16 | **Third-party transfer** of data to a hosting or registry provider outside Kosovo | Unknown | Medium | Not confirmed | Section 10 |

## 8. Mitigations (existing and proposed)

Existing in the prototype:

- Personal data is off-chain; only salted commitments are anchored.
- Per-field public or private classification.
- Holder-chosen, expiring, revocable disclosure bound to one institution; the holder sees access history.
- Correction and misuse request channels.
- Hash-chained audit log with signed external checkpoints.
- Four-eyes approval for sensitive lifecycle steps.
- Field encryption at rest in the application.

Proposed (not implemented): DPIA sign-off before real data; DPO appointment; retention schedule and automated deletion of off-chain data; erasure and rectification workflow interface; breach workflow; salt policy and destruction procedure; batching and delayed anchoring; non-sequential public identifiers and enumeration protection; review of public flags for civil status and medical profiles; strong authentication of receiving institutions; minimal verification logs with short retention; processor contracts; qualified seals through a listed trust service provider (LR-02); security testing programme (Art. 31(1.4)); record of processing activities (Art. 29).

## 9. Data-subject rights handling (Law 06/L-082)

| Right | Article | Prototype state | Open point |
|---|---|---|---|
| Information at collection | 12, 13 | Not implemented | Privacy notice for holders and receiving institutions |
| Access | 14 | Holder can see credentials and access history; no formal request workflow | Include verification logs held by the platform |
| Rectification | 15 | Correction request exists; no workflow | A correction is a new credential version with a status event; the old commitment stays on the ledger. For health records, Law 2004/38 Art. 19.4 requires that the original entry stays preserved after correction |
| Erasure | 16 | Request table exists; no workflow | Off-chain deletion; salt destruction; exceptions in Art. 16(3) (legal obligation or public-interest task, archiving). Interaction with Law 08/L-111 retention (LR-17) |
| Restriction | 17 | Not implemented | A suspended state could serve, but it is a different concept |
| Portability | 19 | Holder can export? Not confirmed | |
| Objection | 20 | Not implemented | Applies where basis is 5(1.5) |
| Automated decisions | 21 | JetaLink makes no eligibility decisions | Receiving institutions must not rely on a status check alone for decisions that significantly affect a person without human review (counsel) |
| Complaint | 52 | n/a | Link to the Agency in the notice |

Art. 10 may be relevant: where a controller cannot identify the data subject from the data it holds, the rights in Arts. 14-19 need not be honoured unless the data subject supplies additional identifying information. Whether that helps for commitments only: counsel question.

## 10. Processors, hosting and cross-border questions

- **Hosting provider.** Not selected. Needs a processor contract with the content required by Art. 27(3) and Art. 32. Location of servers: Not confirmed.
- **Compellio Registry.** Role and location: Not confirmed. A contract and a description of what it receives and stores are needed.
- **Blockchain node operators.** If a public or permissionless chain is used, anyone may read the ledger and nodes are spread across many countries. Questions: is the commitment personal data; if it is not, no transfer arises; if it is, the controller cannot sign contracts with unknown node operators and a transfer under Arts. 44-49 (adequacy list kept by the Agency under Art. 46; authorisation by the Agency under Art. 49) would be hard to justify. Prefer a permissioned deployment with known operators in jurisdictions on the Agency's list, or with Agency authorisation.
- **Backup and support providers.** To be listed.
- **Transfers by receiving institutions.** Out of scope for the platform but to be addressed in terms of use.
- Regulation 06/2022 of the Agency on the internal procedure for authorising international transfers is listed on the GZK page of Law 06/L-082; its text was not opened.

## 11. Retention (pending counsel)

No retention schedule is set. All profiles show `retention: requires_legal_confirmation`. Do not set periods without counsel. Law 08/L-111 Art. 18 gives the State Archives Agency a consent role over each record creator's list of retention periods; Art. 13 requires handover of archival material older than 30 years (LR-17). Validity periods already present in the profiles (health licence 60 months, civil-status extract 6 months, medical fitness 12 months) are credential validity, not data retention, and are also not confirmed by counsel.

Candidate retention questions per data class: credential record; off-chain encrypted fields; disclosure links (expired or revoked); verification-event logs; access history; audit log (hash chain makes selective deletion hard); request records; receiving institution's record of the version relied on.

## 12. Breach-notification skeleton (Law 06/L-082 Arts. 33-34)

1. **Detect and log.** Any member of staff, processor or monitoring system raises an incident. Start a timestamp for "became aware".
2. **Triage within hours.** Is personal data affected (including keys, salts, field data, logs)? Categories and approximate number of persons and records.
3. **Contain.** Revoke links and keys, rotate salts and keys where possible, preserve evidence.
4. **Decide on notification to the Agency.** Art. 33(1): without undue delay and where feasible within 72 hours of awareness, unless a risk to rights and freedoms is unlikely. Late notices must give reasons. A processor must tell the controller without undue delay (Art. 33(2)).
5. **Content of notice (Art. 33(3)).** Nature of the breach with categories and approximate numbers; contact of the DPO or other contact point; likely consequences; measures taken or proposed.
6. **Decide on notification to the holders.** Art. 34: required where a high risk is likely, in clear language; not required if the data was unintelligible to unauthorised persons (for example encrypted), if later measures remove the risk, or if disproportionate effort (then a public communication).
7. **Record.** Keep an internal breach register with facts, effects and measures.
8. **Check other regimes.** Law 08/L-173 on Cyber Security reporting: scope and duty Not confirmed (LR-18). Trust-service incidents under Law 08/L-022 Art. 31 for qualified providers (not read in detail).

Contacts to fill in once roles exist: controller, DPO, Information and Privacy Agency contact, Compellio contact, hosting contact, legal counsel.

## 13. Decisions needed

From qualified Kosovo counsel:

1. Is the salted commitment personal data, and does the answer depend on salt handling?
2. Roles and responsibility among issuer, operator, Compellio and node operators.
3. Legal basis for each operation in section 5, including public verification and health data.
4. Whether issuing and verifying electronic credentials is within each issuer's mandate and whether legal effect needs a qualified seal (LR-02).
5. Retention and archive duties per credential type (LR-17).
6. How erasure and rectification are met given immutability.
7. Whether a DPIA and prior consultation under Arts. 35-36 are required before a pilot.
8. Whether Law 08/L-173 applies to an operator (LR-18).
9. Whether any separate municipal rule applies where a municipality is an issuer. The 2026 MLGA regulation read for this project concerns only that ministry's own employee data (LR-22).

From the Information and Privacy Agency (by prior consultation or advice, Art. 36 and Art. 64(1.2)):

1. Its view on whether commitments anchored on a ledger fall under the law.
2. Treatment of a public or cross-border ledger and the transfer rules.
3. Expectations for the DPIA on health-related credentials.
4. Whether linking with state registers would need notice or authorisation under Art. 86.
