ALTER TABLE "OpportunityApplication"
  ADD COLUMN "awardStage" TEXT,
  ADD COLUMN "interview" JSONB,
  ADD COLUMN "interviewAssessment" JSONB,
  ADD COLUMN "offerLetter" TEXT,
  ADD COLUMN "awardUpdatedAt" TIMESTAMP(3),
  ADD CONSTRAINT "award_stage_valid" CHECK ("awardStage" IS NULL OR
    ("awardStage" = 'WAITLISTED' AND status = 'SHORTLISTED') OR
    ("awardStage" IN ('OFFERED','ACCEPTED','CONFIRMED') AND status = 'SELECTED') OR
    ("awardStage" = 'DECLINED' AND status = 'NOT_SELECTED'));
CREATE INDEX "award_queue" ON "OpportunityApplication" ("opportunityId","awardStage","awardUpdatedAt");
