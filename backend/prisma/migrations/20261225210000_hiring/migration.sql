CREATE TABLE "JobCase" (
 "applicationId" text PRIMARY KEY REFERENCES "OpportunityApplication"(id) ON DELETE CASCADE,
 data jsonb NOT NULL, participants text[] NOT NULL DEFAULT '{}', starts timestamp(3), ends timestamp(3), due timestamp(3)
);
CREATE INDEX "JobCase_due_idx" ON "JobCase"(due);
CREATE INDEX "JobCase_starts_idx" ON "JobCase"(starts);
CREATE INDEX "JobCase_participants_idx" ON "JobCase" USING gin(participants);
CREATE TABLE "HiringRecord" (
 id text PRIMARY KEY, "applicationId" text NOT NULL REFERENCES "OpportunityApplication"(id) ON DELETE CASCADE,
 version integer NOT NULL, actor text NOT NULL, action text NOT NULL, payload jsonb NOT NULL,
 pdf bytea, "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE("applicationId",version)
);
CREATE FUNCTION immutable_hiring_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append a revision instead'; END $$;
CREATE TRIGGER freeze_record BEFORE UPDATE ON "HiringRecord" FOR EACH ROW EXECUTE FUNCTION immutable_hiring_record();
ALTER TABLE "OpportunityApplication" DROP CONSTRAINT job_stage_matches_status,
 ADD CONSTRAINT job_stage_matches_status CHECK ("jobStage" IS NULL OR
 ("jobStage"='RECEIVED' AND status='SUBMITTED') OR
 ("jobStage" IN ('UNDER_REVIEW','SCREENING','ON_HOLD') AND status='UNDER_REVIEW') OR
 ("jobStage" IN ('SHORTLISTED','INTERVIEW_SCHEDULED','INTERVIEW_COMPLETED') AND status='SHORTLISTED') OR
 ("jobStage" IN ('FINAL_SELECTION','OFFER_PENDING_APPROVAL','OFFER_ISSUED','OFFER_ACCEPTED','HIRED') AND status='SELECTED') OR
 ("jobStage"='WITHDRAWN' AND status='WITHDRAWN') OR
 ("jobStage" IN ('REJECTED','OFFER_DECLINED') AND status='NOT_SELECTED'));
CREATE OR REPLACE FUNCTION guard_job_selection() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE places numeric;
BEGIN
 IF OLD."jobStage"='HIRED' AND NEW."jobStage" IS DISTINCT FROM OLD."jobStage" THEN RAISE EXCEPTION 'Hire is final'; END IF;
 IF NEW."jobStage" IN ('FINAL_SELECTION','OFFER_PENDING_APPROVAL','OFFER_ISSUED','OFFER_ACCEPTED','HIRED')
 AND OLD."jobStage" IS DISTINCT FROM NEW."jobStage" THEN
 SELECT COALESCE("jobCapacity",(details->>'vacancies')::numeric) INTO places FROM "Opportunity"
 WHERE id=NEW."opportunityId" AND type='JOB' FOR UPDATE;
 IF places IS NULL OR places<>trunc(places) OR places <= (SELECT count(*) FROM "OpportunityApplication"
 WHERE "opportunityId"=NEW."opportunityId" AND id<>NEW.id AND "jobStage" IN
 ('FINAL_SELECTION','OFFER_PENDING_APPROVAL','OFFER_ISSUED','OFFER_ACCEPTED','HIRED')) THEN RAISE EXCEPTION 'Capacity exhausted'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TABLE "JobLetterTemplate"(
 "organizationId" text NOT NULL REFERENCES "Organization"(id) ON DELETE CASCADE,
 name varchar(80) NOT NULL, fields jsonb NOT NULL,
 PRIMARY KEY ("organizationId",name)
);
