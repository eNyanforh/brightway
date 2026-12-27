# Higher education architecture decision

Preserve SCHOOL, NGO and COMPANY. Add HIGHER_EDUCATION after TVET in the ordered Campus engines. Only verified eligible schools can select degree delivery. Keep Grade School and TVET in the same organization. Retain the original engine and every historical migration. Add enum values in a dedicated migration before constraints use them.

The organization remains authoritative for identity, verification, images and contact information. Campus owns its academic defaults and institution subtype. Optional faculties contain departments. Internal programs have versioned curricula and are distinct from public Program listings. Catalog courses belong to curricula. An offering is one section of one course in a dated term. Academic eligibility never follows from invitation acceptance. Issue immutable, per-campus learner identifiers against existing accounts, with a serialized counter and a unique database constraint.

Every foreign key between academic records includes campus identity. Each write rechecks the authenticated actor, current institution, eligibility, engine, role and record inside a transaction. Serialize registration on the organization row. Primary admin manages grants. Academic managers configure structure. Registrar responsibilities cover placement. Assigned instructors manage teaching. Active learners may read enrolled sections and update their own progress. Do not grant authority to titles alone. Keep academic conversations outside public search and feeds.

Review shared enum, organization staff response, navigation, workflow triggers and Prisma schema with Developer A before integration. PR #190 conflicts with main and shares the route and schema files. No pending scholarship edits are copied. Validate fresh and populated migrations, replay and isolated archive restoration before promotion. Roll back by disabling preview and restoring an independently validated snapshot if necessary. Never reset the source.

## Integration sequence

The single-revision integration candidate takes #202 then #204 then #206, plus #203 then #205. It supersedes standalone #201 and the earlier cumulative drafts. Do not merge both histories. Run CI against the current checkout. No pinned second checkout or branch pairing. Keep release disabled pending live authorization and user acceptance.
