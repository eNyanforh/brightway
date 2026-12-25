CREATE TYPE "JobRole" AS ENUM ('HIRING_MANAGER', 'RECRUITER', 'SCREENING_REVIEWER', 'INTERVIEWER', 'OFFER_APPROVER');
CREATE TYPE "JobStage" AS ENUM ('RECEIVED', 'UNDER_REVIEW', 'SCREENING', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'FINAL_SELECTION', 'OFFER_PENDING_APPROVAL', 'OFFER_ISSUED', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'HIRED', 'REJECTED', 'WITHDRAWN', 'ON_HOLD');
ALTER TABLE "Opportunity" ADD COLUMN "teamVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "jobCapacity" INTEGER CHECK ("jobCapacity" IS NULL OR ("jobCapacity" > 0 AND type = 'JOB'));
ALTER TABLE "OpportunityApplication" ADD COLUMN "jobStage" "JobStage";
ALTER TABLE "OpportunityApplicationEvent" ADD COLUMN "jobStage" "JobStage";
UPDATE "OpportunityApplication" a SET "jobStage" =
 (CASE a.status WHEN 'SUBMITTED' THEN 'RECEIVED' WHEN 'UNDER_REVIEW' THEN 'UNDER_REVIEW'
 WHEN 'SHORTLISTED' THEN 'SHORTLISTED' WHEN 'SELECTED' THEN 'FINAL_SELECTION'
 WHEN 'NOT_SELECTED' THEN 'REJECTED' WHEN 'WITHDRAWN' THEN 'WITHDRAWN' END)::"JobStage"
 FROM "Opportunity" o WHERE o.id=a."opportunityId" AND o.type='JOB' AND a.status <> 'DRAFT';
CREATE INDEX "OpportunityApplication_opportunityId_jobStage_createdAt_id_idx"
 ON "OpportunityApplication" ("opportunityId","jobStage","createdAt",id);
CREATE TABLE "JobAssignment" (
 "opportunityId" TEXT NOT NULL REFERENCES "Opportunity"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "membershipId" TEXT NOT NULL REFERENCES "OrganizationMembership"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 role "JobRole" NOT NULL, PRIMARY KEY ("opportunityId","membershipId"));
CREATE INDEX "JobAssignment_membershipId_role_idx" ON "JobAssignment" ("membershipId",role);
CREATE TABLE "JobNote" (
 id TEXT PRIMARY KEY, "applicationId" TEXT NOT NULL REFERENCES "OpportunityApplication"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "authorId" TEXT NOT NULL, "authorName" TEXT NOT NULL, body VARCHAR(2000) NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "JobNote_applicationId_createdAt_idx" ON "JobNote" ("applicationId","createdAt");
CREATE FUNCTION validate_job_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM "Opportunity" o JOIN "OrganizationMembership" m ON m."organizationId"=o."organizationId"
    WHERE o.id=NEW."opportunityId" AND o.type='JOB' AND m.id=NEW."membershipId" AND m.enabled AND m.role='STAFF'
      AND 'organization.applications.review'=ANY(m.permissions)
      AND NOT EXISTS (SELECT 1 FROM "OpportunityApplication" a WHERE a."opportunityId"=o.id AND a."applicantId"=m."accountId" AND a."submittedAt" IS NOT NULL))
 THEN RAISE EXCEPTION 'Invalid vacancy assignment'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER job_assignment_guard BEFORE INSERT OR UPDATE ON "JobAssignment" FOR EACH ROW EXECUTE FUNCTION validate_job_assignment();

-- A later reinstatement of an organization permission must not revive old job access.
CREATE FUNCTION revoke_job_assignments() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT NEW.enabled OR NEW.role <> 'STAFF' OR NOT ('organization.applications.review'=ANY(NEW.permissions)) THEN
   WITH removed AS (DELETE FROM "JobAssignment" WHERE "membershipId"=NEW.id RETURNING "opportunityId")
   UPDATE "Opportunity" SET "teamVersion"="teamVersion"+1 WHERE id IN (SELECT "opportunityId" FROM removed);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER revoke_job_assignments AFTER UPDATE OF enabled,permissions,role ON "OrganizationMembership"
 FOR EACH ROW EXECUTE FUNCTION revoke_job_assignments();

-- The inactive stages are reserved for subsequent migrations and cannot be written yet.
ALTER TABLE "OpportunityApplication" ADD CONSTRAINT job_stage_matches_status CHECK (
 "jobStage" IS NULL OR
 ("jobStage"='RECEIVED' AND status='SUBMITTED') OR
 ("jobStage" IN ('UNDER_REVIEW','SCREENING','ON_HOLD') AND status='UNDER_REVIEW') OR
 ("jobStage"='SHORTLISTED' AND status='SHORTLISTED') OR
 ("jobStage"='FINAL_SELECTION' AND status='SELECTED') OR
 ("jobStage"='WITHDRAWN' AND status='WITHDRAWN') OR
 ("jobStage"='REJECTED' AND status='NOT_SELECTED')
);
CREATE FUNCTION guard_job_selection() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE places numeric;
BEGIN
 IF NEW."jobStage"='FINAL_SELECTION' AND OLD."jobStage" IS DISTINCT FROM NEW."jobStage" THEN
   SELECT COALESCE("jobCapacity", (details->>'vacancies')::numeric) INTO places
     FROM "Opportunity" WHERE id=NEW."opportunityId" AND type='JOB' FOR UPDATE;
   IF places IS NULL OR places <> trunc(places) OR places <=
      (SELECT count(*) FROM "OpportunityApplication" WHERE "opportunityId"=NEW."opportunityId" AND "jobStage"='FINAL_SELECTION' AND id<>NEW.id)
   THEN RAISE EXCEPTION 'Invalid or exhausted job capacity'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER job_capacity_guard BEFORE INSERT OR UPDATE OF "jobStage" ON "OpportunityApplication"
 FOR EACH ROW EXECUTE FUNCTION guard_job_selection();
