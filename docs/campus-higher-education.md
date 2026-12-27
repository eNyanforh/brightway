# Higher education architecture decision

Preserve SCHOOL, NGO and COMPANY. Add HIGHER_EDUCATION after TVET in the ordered Campus engines. Only verified eligible schools can select degree delivery. Keep Grade School and TVET in the same organization. Retain the original engine and every historical migration. Add enum values in a dedicated migration before constraints use them.

The organization remains authoritative for identity, verification, images and contact information. Campus owns its academic defaults and institution subtype. Optional faculties contain departments. Internal programs have versioned curricula and are distinct from public Program listings. Catalog courses belong to curricula. An offering is one section of one course in a dated term. Academic eligibility never follows from invitation acceptance. Issue immutable, per-campus learner identifiers against existing accounts, with a serialized counter and a unique database constraint.

Every foreign key between academic records includes campus identity. Each write rechecks the authenticated actor, current institution, eligibility, engine, role and record inside a transaction. Serialize registration on the organization row. Primary admin manages grants. Academic managers configure structure. Registrar responsibilities cover placement. Assigned instructors manage teaching. Active learners may read enrolled sections and update their own progress. Do not grant authority to titles alone. Keep academic conversations outside public search and feeds.

Review shared enum, organization staff response, navigation, workflow triggers and Prisma schema with Developer A before integration. PR #190 conflicts with main and shares the route and schema files. No pending scholarship edits are copied. Validate fresh and populated migrations, replay and isolated archive restoration before promotion. Roll back by disabling preview and restoring an independently validated snapshot if necessary. Never reset the source.

## Integration sequence

The single-revision integration candidate takes #202 then #204 then #206, plus #203 then #205. It supersedes standalone #201 and the earlier cumulative drafts. Do not merge both histories. Run CI against the current checkout. No pinned second checkout or branch pairing. Keep release disabled pending live authorization and user acceptance.

## Application contract

All paths use the existing session. Under /organization-workspace/:organizationId/campus/degree, GET returns the role-filtered workspace and GET /rooms/:section the assigned or enrolled room. POST /:kind accepts only the strict schemas in degree.schema.js and returns the affected ID. Use the trusted client origin for POST. No caches. Personal institution discovery uses /my-campus/degrees. First-page limits are 200 catalog entries, 50 posts and 500 attendance records. Pagination is outstanding.

| Authority | Operations |
|---|---|
| Primary administrator | Assign the engine-scoped grants and perform academic operations |
| Academic manager | Settings, academic hierarchy, timetable, enrollment and manual student numbers |
| Registrar | Register, change status, place or withdraw students. No course authoring |
| Assigned lecturer | Modules, lessons, discussions, announcements, attendance for assigned sections |
| Enrolled student | View published content, post discussions and mark lessons complete |

All other titles confer no additional authority. Do not assume dean, assistant or examinations permissions. Dates use ISO UTC instants, teaching minutes use the institutional timezone. Intervals are half open. Current services cover compulsory and elective classification but lack prerequisite history and automatic eligibility decisions. Attendance records are unique and cannot be overwritten in the UI. Content is plain text. Do not advertise file uploads or live conferencing here.

## Classroom materials and meetings

Add tenant-bound DegreeResource and DegreeMeeting records under existing lesson and offering identities. Archive file metadata after removal. Download requires a fresh membership check before and after storage reads. The API returns attachments only. Reuse BrightWay R2 and evidence processing with a separate private R2_CAMPUS_BUCKET. Require administrative confirmation of private bucket setup with CAMPUS_PRIVATE_STORAGE=true. Default quota 100 MiB per institution, adjustable using CAMPUS_QUOTA_BYTES. Never publish object keys. No scanner was identified in source search. Restrict uploads to validated PDFs and normalized photos. Further provider review is required for Office documents, media and malware scanning.

Source search found meeting links in events and scholarships but no RTCPeerConnection or WebRTC classroom platform. Use scheduled HTTPS Google Meet or Zoom links with no embedded credentials, only for active authorized sections. Require provider lobby, authenticated participants and host admission. Links can be copied after joining. No native conferencing routes or recording infrastructure are enabled. No provider license is provisioned. The incremental provider cost depends on host licenses and recording retention. Storage demand equals total stored bytes and request volume. Do not estimate a currency total without a provider plan, cohort size and retention schedule.

### Course registration review

Keep one DegreeEnrollment per campus, student and offering. An additive nullable requestId identifies the current PENDING attempt. Existing rows require no change. The student can request a published offering for their own active curriculum and retract a pending attempt. The registrar must use the exact current request identifier to approve or decline it. Approval revalidates current eligibility, schedule, credit load and seat count in the serialized campus transaction. Pending attempts grant no access and reserve no seats. Keep administrative direct enrollment separate. Retain prior outcomes in VirtualCampusAudit. Use the existing backup procedure, pause writes on rollback and keep the nullable column until recovery verification.

### Attendance decisions

Keep the existing unique attendance mark per learner, date and section. Add a revision counter and nullable finalization timestamp. Existing marks remain unfinalized until reviewed. The assigned instructor can correct an open mark with a reason or finalize it. A finalized mark requires the assigned instructor to also hold the registrar grant to amend it. The record stays finalized. Require the exact revision for every decision and retain prior values, actor, reason and time in VirtualCampusAudit in the same transaction. Never include correction notes in learner responses. Export only finalized marks for the current instructor. Do not reset existing records or remove the added columns on rollback.

### Integration and recovery checklist

The #211 tree includes 89d6b58 (#212) unchanged. Do not discard its login, notifications or reporting changes when reconciling parents. #213 adds ChallengeEntry and related records to schema.prisma alongside Account, Opportunity and an independent migration 20261227170000_challenge_participation. #190 also touches shared files. Coordinate schema review before promoting a combined tree. Reconcile both sets of relations, preserve every migration and regenerate the client. Never replace a newer schema with a snapshot from this branch.

1. Review #207 → #208 → #209 → #210 → #211 → #214 → #215. Retarget only after reviewed parent integration. Validate the resulting tree against current main. Do not merge both the legacy and integrated proposals.
2. Use disposable PostgreSQL 16 instances. Run prisma validate, generate, migrate deploy, then run migration replay and the database suite. Repeat with a sanitized populated pre-upgrade snapshot. Compare scoped identifiers, student and enrollment counts, marks, relationships and application reads. The post-upgrade archive test alone does not prove pre-upgrade compatibility.
3. Before any authorized deployment, pause writes, retain an encrypted pg_dump custom archive with restricted access and separately retain the versioned private objects. Restore into a new empty database using pg_restore with exit-on-error and single-transaction. Compare records and constraints. Verify object hashes, access controls and application reads using isolated configuration. Never log credential strings or personal records.
4. Keep preview disabled on failure. Stop writes and identify records created after the backup before considering recovery. Reconcile newer records and verify compatibility with the previous application version. Obtain operational authorization before switching any live connection or restoring production. Keep the original database intact.
5. Current checks run on one checkout. Remove review-branch filters once the series lands, preserving main triggers. Repeat Jobs, Management, Opportunities and regular BrightWay checks on the final combined main candidate. No live release decision is implied by the preview suite.

### Admission placement contract

A manager can map a new DegreeProgram to a published Program owned by the same organization. The mapping is optional and immutable. A registrar selects a matching accepted application and curriculum. Resolve identity on the server, retain only the admission reference and issue a REGISTERED profile. Activation and course registration remain separate. Return no application answers, contact data, documents or decisions for other programs. Serialize use of one admission across academic engines. Add nullable references only. Rollback disables conversion without deleting historical links.

### Private classroom conversations

Add a single level of replies using a composite reference to the same campus and offering. Assigned instructors control topic locks, announcement pins and removal. Preserve removed messages for review and hide the entire thread when the parent is hidden. Collect one private report per reporter per post with a category and review status. Reviewers must be assigned instructors. Do not include reporter identities in the classroom payload. Keep content and reports outside public posts, feeds, search and email. Use existing audit events for moderation actions.

### Catalog dependencies and academic credit

Use a tenant-scoped directed edge between two courses for each prerequisite or corequisite. Managers configure requirements before offerings exist. Reject cycles and self references. For a prerequisite require verified completion. For a corequisite allow prior completion or an active enrollment in the same term. Check on request, decision and direct placement and refuse withdrawal that would break an active dependency. Academic managers may record verified prior credit with an external record reference for another account. Capture credit value at award time and disclose only course, credit and date to the learner. This record is distinct from lesson progress and is not a grade. Keep existing enrollments unchanged. No automatic credit backfill.

### Module release

Extend DegreeModule with an optional UTC release instant, sequential switch and archive flag. Defaults preserve all existing behavior. A learner needs both publication and a released, unarchived parent module. In sequential modules expose only completed lessons and the first unfinished published lesson up to the first gap. Gate completion and file retrieval independently on the same rule. Archived modules retain history and can be restored by the assigned instructor. Edits preserve completion records.

### Academic calendar boundaries

Keep term.opens and term.closes for normal registration. Add tenant-bound DegreeWindow rows for add/drop, teaching, holidays, examinations and results with half-open UTC bounds inside a term. Require manager authorization for scheduling and term closure. Reject overlapping windows of the same type, teaching/exam overlap and holiday/exam overlap. Block meeting placement on holidays and reject holidays overlapping existing non-cancelled meetings. Closed terms retain enrollment and attendance history. Display verified organization contact and location details without duplicating them.

### Scoped appointments

Primary administrators can appoint an enabled BrightWay staff membership as a dean for one faculty, department head for one department, or academic director for the institution. A membership revision change invalidates appointments, including suspension and rehire. Reappointment is explicit. Appointment scope grants access only to non-confidential program summaries under that unit, never to rosters, grades, teaching, registrar functions, appointments or the application inbox. Continue to check independent engine permissions. Keep the primary administrator and existing Campus grants authoritative. Retain revoked appointments for audit.

### Notification contract

Reuse PlatformNotification with the existing CAMPUS kind and generic Learning destination. Do not include names, room identifiers, course titles, attendance marks, links, discussion content or grades in the notification title or destination. A notification does not confer access. Create rows inside the academic transaction, deduplicate events and suppress self-notifications. Only active enrolled learners or a currently authorized topic author may receive a classroom notice. This change needs no central notification service change.

### External teaching materials

DegreeLesson receives two nullable fields for the label and address of an external educational resource. Only assigned instructors may attach or clear one. Allow canonical HTTPS YouTube and Vimeo recording links, OpenStax textbook details and Khan Academy study pages. Explicitly exclude credentials, playlist and tracking options, alternate ports and arbitrary redirection links. Never fetch previews server-side or load third-party players automatically. Disclose the provider before leaving BrightWay. These are links to externally approved content, not private storage. Never use these links for student data or recordings requiring institutional access control.

### Review follow-up after #216

Continue in numeric order through #226. These PRs use a single checkout of the candidate under test. The three Campus workflows accept main and feature/campus- or fix/campus- branches, without a second checkout. The deployment decision remains separate. The contact panel reads existing organization data. The grade-school and TVET admissions services filter records used by degree placement. No changes to the Opportunities implementation.

| Operation under degree | Authority | Restriction |
|---|---|---|
| place | Academic manager or registrar | Matched unused accepted application and curriculum, then separate activation |
| appoint, revokeAppointment | Primary administrator | Current enabled organization staff. Membership revision change invalidates leadership access |
| requirement, priorCredit, releaseCourse | Academic manager | Same institution and curriculum, no self-awards, immutable evidence reference |
| window, cancelWindow, closeTerm | Academic manager | No conflicting windows. Closed periods disable room access |
| reply, report | Enrolled learner or assigned instructor | Parent must be visible, replies require an unlocked topic |
| review, pin, lock, revise | Assigned instructor | Same section. Only the author revises an announcement |
| editModule, editLesson, reference | Assigned instructor | Scoped content, restricted provider paths |
| GET workspace and rooms | Effective role and enrollment | Separate response fields for staff, leadership and own progress |

The seven migrations from 000700 through 001300 are additive. No Campus access follows from an application decision, title, external reference or notification. Production access, production credentials and production storage configuration are outside these review branches.

### Returning students and grading configuration

Keep DegreeStudent as the stable institutional identity. Add one DegreeRegistration per institution, student and term, referencing the curriculum valid for that period. A registrar can advance an active student within the same program during an open registration or add/drop window. Term registration alone grants no classroom access. Preserve prior terms and backfill existing placements from the offering curriculum. Abort on ambiguous historical data. Store grading bands on the term and freeze them when the first registration is recorded. No inferred marks or grade publication.

### Delegated section duties

Bind a duty to one existing organization staff membership revision and one section. Only the primary administrator may delegate or revoke it. Teaching assistants may propose unpublished modules for the assigned lecturer to review. Examination officers may schedule section exam sittings within an institutional exam window. Neither duty confers roster, grade, application or private file access. Recheck active membership, section, term and duty on every action. Keep the central permission catalog unchanged.

### Private media processing

The R2 classroom bucket remains isolated. Enable short MP4 and MP3 attachments only when a host supplies ClamAV and FFmpeg with current signatures and restricted execution. Invoke fixed binaries without a shell using standard input only. Reject missing tools, timeouts, scanner failures, type mismatches and oversized output. Scan the original and normalized files. Do not send private files to external scanning providers. Retain the existing 5 MiB limit and attachment-only access. No production enablement until operations verifies isolation, resource limits, signature refresh, R2 backup and deletion. Office uploads remain unavailable pending a validated document sanitization path.

### Catalog revisions and timetable changes

Draft course descriptions and credit values are editable with optimistic revision checks. Preserve published history by copying the catalog fields and dependency edges to a new unpublished code within the same curriculum. Never copy participants or content from a classroom. Keep prior draft values in a separate scoped revision table. Changes to the weekly lecturer, room or time require an academic manager and must be checked against active students, authorized teachers and room use. Avoid reassigning an existing live meeting link to a different lecturer.

### Single-class changes

Retain weekly section schedules. A DegreeException identifies one original class date in the institution time zone. A manager may cancel that occurrence or move it to a dated interval in the same term. Validate the original weekday, disallow ambiguous midnight crossings, check holidays, exams, room, teacher and student occupancy. Notify enrolled participants without disclosing private content. Keep override history in the audit log. Do not move a weekly series with outstanding exceptions.
