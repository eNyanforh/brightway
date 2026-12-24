ALTER TABLE "OpportunityApplication" ADD COLUMN "scholarshipDeclarations" JSONB,
ADD COLUMN "scholarshipScreening" JSONB;

CREATE TABLE "ScholarshipReview" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "assessment" JSONB,
    "score" DOUBLE PRECISION,
    "eligible" BOOLEAN,
    "recommended" BOOLEAN,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ScholarshipReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ScholarshipReview_complete_check" CHECK (
      ("completedAt" IS NULL AND "assessment" IS NULL AND "score" IS NULL AND "eligible" IS NULL AND "recommended" IS NULL)
      OR ("completedAt" IS NOT NULL AND "assessment" IS NOT NULL AND "score" IS NOT NULL AND "score" BETWEEN 0 AND 100 AND "eligible" IS NOT NULL AND "recommended" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "ScholarshipReview_applicationId_membershipId_key" ON "ScholarshipReview"("applicationId", "membershipId");
CREATE INDEX "ScholarshipReview_membershipId_active_idx" ON "ScholarshipReview"("membershipId", "active");
ALTER TABLE "ScholarshipReview" ADD CONSTRAINT "ScholarshipReview_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "OpportunityApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ScholarshipReview" ADD CONSTRAINT "ScholarshipReview_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "OrganizationMembership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
