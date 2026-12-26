# Jobs readiness review for PR 194

Review base cdf5243. Audit started at 5616351. This branch is for isolated review. See the [operating guide](jobs-phase-3.md) for the role matrix, states, processing, API, local upgrade and restore commands. Phase [one](jobs-phase-1.md) and [two](jobs-phase-2.md) describe the upstream services.

## Corrective register

| ID | Reproduction and impact | Change and evidence |
| --- | --- | --- |
| J1 high | Opening an organization loaded every application, profile, case and history before filtering. | Apply role and cohort predicates in PostgreSQL, load at most 25 applicant projections, aggregate manager reports separately and rank across pages. Compare measurements below. |
| J2 high | Standard PDF encoding refused international names. | Embed matching font subsets, preserve complete words when possible and stop before approval for unsupported characters. Unit coverage includes mixed scripts, missing glyphs and pagination. |
| J3 medium | System expirations had a record and notification but no applicant timeline entry. | Project the public expiry outcome from the immutable record without inventing an actor. Assert the event after the deadline sweep. |
| J4 high | Prior video round locations remained in the projection after cancellation or replacement. | Redact inactive video locations and mark active rounds cancelled on removed or cancelled jobs. The external meeting provider controls links already distributed. |
| J5 medium | Mobile interview panel checkboxes inherited full-width form styling. | Keep a full-size label target and align a smaller checkbox beside the name. |
| J6 high | Service-only hiring decisions left critical interactions outside browser coverage. | Separate opt-in Chromium flow with version, actor and action checks against committed records. Keep service races in the regular database suite. |

## Local service measurements

Seven sequential reads at each size in isolated PostgreSQL with a single synthetic vacancy, one historical selection, the remaining applicants shortlisted and small profile snapshots. Values include authorization and Prisma, exclude network and browser costs. Response sizes are serialized JSON lengths for ASCII-dominant synthetic data. The old query returned the entire roster. New values cover the first page and aggregate summary. These are different payloads for the same workspace entry point.

| Applications | Prior median ms | New median ms | Prior length | New length |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 18 | 17 | 41,586 | 11,382 |
| 1,000 | 28 | 22 | 416,776 | 11,404 |
| 10,000 | 172 | 37 | 4,177,666 | 11,439 |
| 50,000 | unmeasured | 105 | unmeasured | 11,450 |

Seven samples cannot support meaningful tail percentiles. Deep offsets, high vacancy counts, large histories, peak concurrency, query plans, memory and the reminder backlog need representative load tests. The job selector still returns assigned vacancy titles and report aggregation scans the selected cohort. No new migrations were required for the corrections.

## Evidence map and remaining checks

The browser runner mounts production components under a memory router with synthetic authenticated sessions, a controlled clock, real Express routes and PostgreSQL. File attachment storage uses a test adapter. Offer bytes use PostgreSQL. The jobs used for publishing, discovery and final hiring are separate synthetic scenarios. Do not interpret combined coverage as a single signed-in journey.

| Steps | Actor and interface | Assertions and limits |
| --- | --- | --- |
| 1 | Administrator | Session injected. Hosted sign-in and MFA browser flow outstanding. |
| 2–5 | Publisher in Job Creation Studio | Two locations, capacity two, skill, language and screening fields. Editor autosave survives reload. Publication checked against discovery. Visual preview parity needs manual review. |
| 6–8 | Applicant discovery and details | Specialization and regional filters, bookmark persistence, alert configuration. Matching notification checked in PostgreSQL. |
| 9–13 | Applicants in application details | Seeded drafts, save, reload, eligibility declarations, profile preview, consent, attachment download and submission. Test storage only. |
| 14–17 | Administration and review | Recruiter assignment, private note, screening, four shortlists and one rejection. Multi-role roster seeded through service. |
| 18–24 | Administrator, candidate and panel | Schedule, confirm, request another time, replace with a two-person panel, complete, assess independently and reopen with reason. |
| 25–31 | Manager, administrator and approver | Compare marks, select, reserve, draft, return, revise, approve independently, issue. Check record version and actor. |
| 32–39 | Candidates and administrator | Download, ask, accept, decline, expire via controlled clock and worker, promote, replace and confirm two hires. Expiration is checked in the database. |
| 40–46 | Administrator and candidate | Count two filled places, close, verify reports and export. Audit, reminders, isolation and revocation use database and service checks. Hosted notification navigation remains open. |

## Release gates

Do not release until the outstanding scenarios have evidence. Exercise full hosted authentication, provider storage and restoration, screen readers, real devices and interrupted requests. Rehearse worker restarts, multi-instance backlog recovery, revocation during active panels, outstanding cases at closure, non-Latin typography beyond tested scripts and policy review of approval independence and retention. Confirm application attachment authorization with the actual provider. External meetings, HR administration and payroll are outside this implementation.
