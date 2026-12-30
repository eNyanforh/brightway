# Decision history

## A07 · Job applications · owner approved 30 December 2026

This amendment supersedes earlier recruitment behavior for Jobs only. Organizations publish and close vacancies. People apply internally once, receive a receipt, track their submission and may withdraw. Authorized staff can read answers, submitted files and the consented snapshot of verified credentials. The separate public profile follows its own access rules. Verification evidence and private review notes stay private. Maintain tenant, membership, vacancy assignment, conflict, session, MFA and file reauthorization checks.

Draft remains a pre-submission state. Show submitted Jobs as Submitted while active and Closed when the deadline passes or the vacancy closes, is cancelled or removed. Withdrawal takes precedence. Closure says nothing about employment. Do not infer an employer decision from an old pipeline stage. Retain immutable events, audit records, existing notices and terminal withdrawal protections. No migration or historical rewrite.

No MVP recruitment actions, calendar, interview or offer documents, hiring reports or scheduled hiring work. The deferred regression fixture runs only in automated tests. Scholarships, Challenges, Events and admissions retain their own decisions. See [deferred work](POST_MVP_BACKLOG.md). Recovery checkpoint aad1a2bfb5fb7658fc0ace4bbe99aa1a07313baf predates this restriction. Use it only in an isolated rehearsal because running it can restart historical hiring work. Prefer a forward fix preserving A07.

| ID | Authority and effect |
|---|---|
| A01 | Owner supplied the original master and sprint plan on 28 December 2026. These replace the interim missing-source assumption in earlier checkpoints and resolve source availability in D01. Original sections 24–28 describe domain boundaries, representative endpoints, navigation, real-time behavior and transitions. Preserve behavior even when internal names differ. |
| A02 | Owner's subsequent Campus instructions and final directive §§4, 10 preserve dedicated institutional management, learner-only My Campus, approved Degree foundation, progression, existing materials, written work, results and revisions alongside separate Grade School and TVET engines. This extends §§1, 17–20. No general online-learning product or Phase 4 authorization. |
| A03 | Final directive §§10–11 preserves institution-owned schedules, manual payments and receipts, corrections and explicit sponsor consent separately from §21 platform charges. No live payments. |
| A04 | Final directive §§6–13 retains internal registration for Events alongside other opportunity types and requires all original global workflows. No public Campus rollout or hosted infrastructure authorization. |
| A05 | Final directive §§14–20 freezes scope. At freeze, D02–15 awaited owner review. A06 supersedes that status. |
| A06 | On 28 December 2026 the project owner approved all 15 recommendations as presented by Agent 1 and authorized continued MVP development. The [approved decision register v1](../development/virtual-campus/OWNER_DECISIONS.md) is normative. Owner approval does not constitute implementation, institutional acceptance, permission to merge or permission to deploy. |

## Approved options

- D01 B · Authority — Apply the latest explicitly approved owner amendments first, then the [master and original sprint plan](../../governance/MVP_SCOPE_FREEZE.md), approved engineering specifications and existing implementation, in that order.
- D02 B · Grading — Institutions define letter grades, pass marks, scales, credits, points, GPA and cumulative GPA, rounding, repeats, failures and transfers.
- D03 C · Progression — The system may recommend promotion, repetition, conditions, probation, outstanding coursework or review. Authorized staff decide.
- D04 C · Graduation — Assess courses, credits, GPA, projects, internships, outstanding work and approved exceptions. Only the institution awards a qualification.
- D05 C · Transcripts — Learners may view published results and unofficial history. Future official requests go to authorized issuers who control recipients, verification, corrections, revocation and delivery logs.
- D06 A then B · Assessments — Preserve materials, written assignments, deadlines, submissions, marking, feedback, results and controlled revisions.
- D07 C · Minors — Under 18, require institution confirmation and verified parent or legal guardian authority as applicable. Record evidence, purpose, consent, withdrawal and changes.
- D08 B · Family — Verified parents and legal guardians may see approved basic details, attendance, published grades, timetables and announcements subject to policy. Sponsors get limited details and relevant notices only.
- D09 B · Fees — Institutions own tuition, registration, lab, exam, graduation and other approved fees, discounts, scholarships, waivers, installments, currency and due dates.
- D10 B · Reconciliation — Cashiers or finance officers record payments, authorized officers issue receipts, supervisors review daily collections, independent reviewers approve reversals, credits, adjustments and close reconciliation on transaction days.
- D11 C · Retention — Long-term academic archives, permanent qualification history where permitted and required, applicable accounting periods, minimum necessary identity evidence, limited application retention, defined security log periods, automatic temp expiry, controlled account erasure or anonymization and encrypted expiring backups.
- D12 B · Pilot — One eligible Liberian Grade School, one TVET institution and one university or college. Internal synthetic tests, then supervised synthetic tests across the applicable 19 roles, then a separately cleared restricted real-data pilot.
- D13 B · Staging — Dedicated private server, separate PostgreSQL and private storage, HTTPS, restricted network, staging mail, MFA, scanning, secret management, monitoring, alerts and encrypted backups at least daily.
- D14 C · Registrar — Delegate registration and enrollment only to registrars or explicitly authorized staff. Academic managers handle calendars, courses, classes and teacher assignments.
- D15 B · Preview — Design an isolated Campus preview for approved institutions, allowlisted synthetic accounts, verified staff, secure sessions, tenant separation, restricted network, audit and emergency shutdown.

Follow the register's phased restrictions and [release gates](RELEASE_GATES.md). Record any subsequent exception with source, affected IDs, risk, tests and rollback before implementation.

