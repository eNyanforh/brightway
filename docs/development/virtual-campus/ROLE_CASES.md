# Supervised Campus acceptance · draft #246

All rows pending. Use only private synthetic accounts and an isolated, approved test destination. No real pupils, live money, live notifications or production records. Keep the [institutional exit criteria and smoke configuration](../../virtual-campus-institution-acceptance.md). Run the package on one SHA. A missing actor, prerequisite, witness or observation leaves that case blocked.

## Execution order

1. Start with a recoverable snapshot. Provision three unrelated approved Liberia organizations with separate identifiers. Use U for Higher Education, S for Grade School and T for TVET. Provision each alias below as a separate verified synthetic identity with its own browser profile. Add one outsider, one peer learner and a second unassigned teacher per tenant. Add the degree delegate and dual-role fixtures specified by the smoke plan. Use MFA for privileged sessions. Keep credentials in private storage only.
2. Prefix permissions with `organization.campus.`. Use the role's engine unless CAMPUS is specified. School and TVET registrar scenarios currently require broader academic management. Obtain explicit test authorization for that scope. Do not infer a registrar-only restriction there. Validate every denial via both navigation and a direct authorized test-client request to the same resource. Record status and confirm zero state change.
3. Run administrators first, then setup and admission, waiting-state checks, placement, teaching and learner steps in alternating order, financial cases and relationship tests. Save an active fixture before testing suspension. For the GET probe use the variables in the linked plan including all degree variables. Run `node --test scripts/campus-institution-smoke.test.mjs` locally then `node scripts/campus-institution-smoke.mjs` only on the approved private runner. Require no degree skip. Use separate approved write sessions for the following cases.
4. Every case must meet all expected and negative outcomes after reload. Run X1–X3 for each role. Record only redacted evidence in an access-controlled ledger. Revoke sessions and isolate fixtures at the end. No deletion of records to simulate rollback.

## Case cards

### S01 · School administrator

Account `uat-s01` requires PRIMARY_ADMIN + school engine. Start with approved school, separate tenant.

1. Activate school, configure year, period, class, section and offering.
2. Assign S03, S02 and S07.
3. Check period calendar and pause behavior.

Pass when observed — Scoped staff and independent workspace, one assigned offering.
Denial checks — Reject cross-campus membership and schedule conflict.

S01 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### S02 · Registrar

Account `uat-s02` requires register (GRADE_SCHOOL). Start with returning pupil and new applicant.

1. Run admission and waiting state, register and activate S04 once.
2. Link separate S05 and S06.
3. Verify denial of promotion, repeat and transfer without academic authority. S01 records the decision. Review placement history, then revoke register and retry.

Pass when observed — Admission alone produces no platform charge. Activation charges once per applicable semester. Prior placement remains.
Denial checks — Duplicate activation cannot double charge. No billing grant from academic duties.

S02 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### S03 · Teacher

Account `uat-s03` requires teach + assigned offering. Start with active S04 on roster.

1. Publish material and written exercise.
2. Save draft attendance, finalize, then assess S04 and release the report.

Pass when observed — One final attendance event, matching released results and preserved original submission.
Denial checks — Reject unassigned roster and in-place final edits. Draft stays private.

S03 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### S04 · Student

Account `uat-s04` requires personal registration. Start with waiting then active placement.

1. Enter My Campus before and after activation.
2. Submit work and review released feedback.
3. Inspect own invoice.
4. With synthetic approval exercise S06 consent and withdrawal.

Pass when observed — Own work and released report only. Scope and expiry visible before sharing.
Denial checks — No other pupil records, grading controls or staff workspace.

S04 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### S05 · Parent or guardian

Account `uat-s05` requires confirmed guardian relationship. Start with pending link to S04, no sponsor consent.

1. Test pending state, confirm the link and review final attendance and released report.
2. Revoke relationship while page remains open.
3. Refocus and reopen.

Pass when observed — Only linked learner visible while authorized. Fresh read after withdrawal denied.
Denial checks — No draft grades, unlinked child or sponsor receipt by guardian status alone.

S05 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### S06 · Authorized sponsor

Account `uat-s06` requires confirmed SPONSOR + explicit finance grant. Start with linked learner and unrelated learner, initially no grant.

1. Run P1–P3.
2. Reopen only after learner approves time-limited finance access.
3. Repeat with expired grant and withdrawn relationship.

Pass when observed — Read-only authorized history. Reopening after withdrawal must deny access.
Denial checks — No other learner, institution or mutation. Finance grant alone must never unlock academic data.

S06 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### S07 · Finance officer

Account `uat-s07` requires billing.manage (CAMPUS) + MFA. Start with active placement and ineligible peer, linked period.

1. Run F1–F4 in this institution.
2. Compare personal and officer statements and the separate platform ledger.

Pass when observed — Receipt, reversal, credit and final balance reconcile to minor units by currency.
Denial checks — Try invalid period, duplicate reference, foreign invoice, overpayment and staff account after grant removal.

S07 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### T01 · Training administrator

Account `uat-t01` requires PRIMARY_ADMIN + TVET engine. Start with approved training institution.

1. Activate TVET, configure program, intake, section, competencies and timetable.
2. Assign T02, T04 and T06.

Pass when observed — Correct instructor and intake calendar. Verify audit of assignments.
Denial checks — Reject cross-engine staff reuse and invalid scheduling.

T01 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### T02 · Instructor

Account `uat-t02` requires teach + assigned training. Start with enrolled trainee and a second section.

1. Share materials, take attendance, issue task, assess T03 and record reassessment.
2. Release outcome.

Pass when observed — Earlier attempts retained and feedback visible only after release.
Denial checks — No unassigned trainee write or mutation of final attempt.

T02 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### T03 · Trainee

Account `uat-t03` requires active personal enrolment. Start with t04 activation and T02 assignment.

1. Open training calendar.
2. Read resource and submit work.
3. Check feedback, reassessment and authorized completion.
4. Exercise T05 consent and revoke.

Pass when observed — Original response and released outcomes remain scoped to trainee.
Denial checks — Try peer records, instructor link and self-certification.

T03 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### T04 · Registrar

Account `uat-t04` requires register (TVET). Start with t01 intake, T03 applicant.

1. Enroll and activate trainee, check intake fee once.
2. Verify T04 cannot complete or certify. T01 verifies completion conditions, issues an eligible certificate once and exercises reasoned revocation. Revoke T04 registration access and retry.

Pass when observed — Intake and prior results preserved. Certificate snapshot and revocation history survive reload.
Denial checks — Deny early completion and duplicate issuance. No finance rights.

T04 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### T05 · Authorized sponsor

Account `uat-t05` requires confirmed SPONSOR + explicit finance grant. Start with linked learner and unrelated learner, initially no grant.

1. Run P1–P3.
2. Reopen only after learner approves time-limited finance access.
3. Repeat with expired grant and withdrawn relationship.

Pass when observed — Read-only authorized history. Reopening after withdrawal must deny access.
Denial checks — No other learner, institution or mutation. Finance grant alone must never unlock academic data.

T05 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### T06 · Finance officer

Account `uat-t06` requires billing.manage (CAMPUS) + MFA. Start with active placement and ineligible peer, linked period.

1. Run F1–F4 in this institution.
2. Compare personal and officer statements and the separate platform ledger.

Pass when observed — Receipt, reversal, credit and final balance reconcile to minor units by currency.
Denial checks — Try invalid period, duplicate reference, foreign invoice, overpayment and staff account after grant removal.

T06 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### U01 · Institution administrator

Account `uat-u01` requires PRIMARY_ADMIN. Start with approved, eligible organization without Campus.

1. Activate Higher Education from the organization entry.
2. Open the independent workspace.
3. Invite U02–U04 and U06 and apply scoped grants.
4. Pause, test entry and resume.

Pass when observed — Only approved engines appear. Verify activity history and no personal student record for the admin.
Denial checks — Unapproved organization cannot activate. Paused campus cannot accept academic writes.

U01 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### U02 · Academic administrator

Account `uat-u02` requires academics.manage. Start with u01 active, eligible lecturer.

1. Create faculty, department, program, curriculum, term, section and course.
2. Assign U04 and timetable the offering.
3. Inspect its calendar.

Pass when observed — Correct course, period and assigned lecturer appear together.
Denial checks — Attempt an overlapping slot and a foreign department reference. Neither may publish.

U02 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### U03 · Registrar

Account `uat-u03` requires register. Start with published program and U05 applicant.

1. Record admission, accept or link the invited student, activate their placement and register the correct term and course.
2. Review registrar history.

Pass when observed — One active enrollment and an auditable change history. Classroom opens only after eligible placement.
Denial checks — Repeat the registration. Attempt to change marks or read billing without grants.

U03 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### U04 · Lecturer

Account `uat-u04` requires teach + assigned offering. Start with enrolled U05, second unassigned section.

1. Post a learning resource.
2. Record attendance and a written task with deadline.
3. After U05 submits, evaluate and release feedback.
4. Exercise authorized result publication and correction with U02.

Pass when observed — Only assigned roster appears. Prior result revisions and original answers survive correction.
Denial checks — Try peer section and change a finalized record in place. Both fail.

U04 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### U05 · Student

Account `uat-u05` requires active personal placement. Start with invitation first, then U03 enrollment.

1. Accept the invitation.
2. Enter My Campus.
3. Open timetable and resource.
4. Submit written work.
5. Compare record before release and after correction.
6. Open own receipt.

Pass when observed — One durable submission, released feedback only and latest published totals counted once.
Denial checks — Attempt copied staff workspace, another student's submission and resubmission after finality.

U05 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

### U06 · Finance officer

Account `uat-u06` requires billing.manage (CAMPUS) + MFA. Start with active placement and ineligible peer, linked period.

1. Run F1–F4 in this institution.
2. Compare personal and officer statements and the separate platform ledger.

Pass when observed — Receipt, reversal, credit and final balance reconcile to minor units by currency.
Denial checks — Try invalid period, duplicate reference, foreign invoice, overpayment and staff account after grant removal.

U06 · SHA ___ UTC ___ tenant alias ___ device ___ actual ___ redacted UI and audit references ___ denial status ___ defect ___ PASS / FAIL / BLOCKED ___ operator ___ institutional witness ___ security witness ___

## Shared acceptance procedures

- F1. Create a period-linked LRD 1200.05 fee schedule. Issue once. Retry unchanged, then attempt duplicate issue and ineligible placement. Require one open invoice. Create a separate USD schedule and verify original line snapshots and currency totals stay independent. Distinct schedule IDs do not establish approved supersession policy.
- F2. Record LRD 200.04 with a unique synthetic reference. Replay the same operation after simulated response loss. Require one receipt and 1000.01 outstanding. Try a second invoice with a reused reference in the same scope. Check payment allocation by invoice ID and the learner's read-only view.
- F3. Reject cancellation while paid. Reverse once with a reason. Retry and require one reversal, original receipt retained and 1200.05 outstanding. Credit 0.05, expect 1200.00. Cancel with reason and verify zero due. Reconcile all entries by actor, reference, invoice and currency against audit. Compare with platform charges separately.
- F4. Repeat across a second tenant and after revoking officer grant. Verify no cross-read, write or change to posted history. Confirm balance by independently summing invoice minus unreversed payments and credits, excluding cancelled invoices. Escalate discrepancies before further writes.
- P1. Confirm relationship alone cannot open financial history. With explicit synthetic learner consent verify the named sponsor, learner, institution, track, scope of historical and future records and expiry. Never infer guardian authority from payment.
- P2. Delay statement response, withdraw consent in another session and release response. Check stale data never appears. Repeat after expiry, relationship revocation, account switch, focus change and page history navigation. Confirm fresh requests fail.
- P3. Observe a connected open statement after withdrawal. Expect a 10 s polling interval plus a 5 s stalled check timeout under normal scheduling. Test offline signal and keyboard refresh. A disconnected or suspended device can retain already displayed information. No guaranteed remote erasure or instantaneous revocation.
- X1. Use keyboard only and a human screen-reader operator on desktop, physical phone and tablet. Check 320, 375, 390, 768 and 1280 CSS px, zoom, contrast, focus return, dialog labels, semantic controls, table scrolling, announced empty/loading/error states and visible focus. Record assistive technology versions and observations.
- X2. Throttle to 400 kb/s and 400 ms latency, interrupt before and after submit, retry and reconcile durable effects. Expect no duplicate, understandable status and retained draft where permitted. Sensitive views must clear on identity changes. Escalate ambiguous writes before retry.
- X3. Switch between personal, organization and Campus. Compare verified badge and identity, refresh and follow notification links through MFA. Exercise Learning, Jobs, Scholarships, Challenges, Explore, network, search and messages with published and private fixtures. Outsider search and copied links must not reveal private titles, grades, balances or files. Check separate management sign-in and permission revocation.

Project owner ___ institutional lead ___ security lead ___ unresolved cases ___ decision ___ date ___. Physical tests and institutional approval remain mandatory.
