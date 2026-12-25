ALTER TABLE "OpportunityApplicationEvent"
  ADD COLUMN "awardAction" TEXT,
  ADD CONSTRAINT "scholarship_event_kind" CHECK ("awardAction" IN
    ('INVITE','CANCEL_INTERVIEW','WAITLIST','ISSUE','ACCEPTED','DECLINED','CONFIRM'));

-- Guard new writes without scanning unrelated application history during rollout.
ALTER TABLE "OpportunityApplication"
  ADD CONSTRAINT "scholarship_offer_required" CHECK (
    "awardStage" IS NULL OR ("awardUpdatedAt" IS NOT NULL AND
    ("awardStage" = 'WAITLISTED' OR NULLIF(btrim("offerLetter"), '') IS NOT NULL))
  ) NOT VALID,
  ADD CONSTRAINT "scholarship_score_valid" CHECK (
    "interviewAssessment" IS NULL OR COALESCE(
      jsonb_typeof(interview) = 'object' AND
      jsonb_typeof("interviewAssessment"->'score') = 'number' AND
      ("interviewAssessment"->>'score')::numeric BETWEEN 0 AND 100 AND
      ("interviewAssessment"->>'score')::numeric = trunc(("interviewAssessment"->>'score')::numeric),
      false)
  ) NOT VALID;
