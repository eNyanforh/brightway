-- No backfill. Only the primary administrator may delegate registration.
BEGIN;
ALTER TABLE "CampusPermissionGrant" DROP CONSTRAINT "CampusPermissionGrant_scope_check";
ALTER TABLE "CampusPermissionGrant" ADD CONSTRAINT "CampusPermissionGrant_scope_check" CHECK (
  (scope = 'CAMPUS' AND permission IN ('organization.campus.manage','organization.campus.announcements.manage','organization.campus.billing.manage')) OR
  (scope IN ('GRADE_SCHOOL','TVET','HIGHER_EDUCATION') AND permission IN
    ('organization.campus.academics.manage','organization.campus.teach','organization.campus.register')));
COMMIT;
