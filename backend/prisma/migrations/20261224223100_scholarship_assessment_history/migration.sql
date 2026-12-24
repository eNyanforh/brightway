CREATE TABLE "ScholarshipAssessmentRevision" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "applicationVersion" INTEGER NOT NULL,
    "assessment" JSONB NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "eligible" BOOLEAN NOT NULL,
    "recommended" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScholarshipAssessmentRevision_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ScholarshipAssessmentRevision_score_check" CHECK ("score" BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX "ScholarshipAssessmentRevision_reviewId_applicationVersion_key" ON "ScholarshipAssessmentRevision"("reviewId", "applicationVersion");
ALTER TABLE "ScholarshipAssessmentRevision" ADD CONSTRAINT "ScholarshipAssessmentRevision_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "ScholarshipReview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prevent accidentally assigning a non-scholarship, cross-tenant or self review.
CREATE FUNCTION "checkScholarshipReviewScope"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "OpportunityApplication" a JOIN "Opportunity" o ON o.id = a."opportunityId"
    JOIN "OrganizationMembership" m ON m.id = NEW."membershipId"
    WHERE a.id = NEW."applicationId" AND o.type = 'SCHOLARSHIP' AND a."submittedAt" IS NOT NULL
      AND m."organizationId" = o."organizationId" AND m."accountId" <> a."applicantId"
  ) THEN
    RAISE EXCEPTION 'Invalid scholarship review scope' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "ScholarshipReview_scope_check" BEFORE INSERT OR UPDATE OF "membershipId", "applicationId"
ON "ScholarshipReview" FOR EACH ROW EXECUTE FUNCTION "checkScholarshipReviewScope"();
