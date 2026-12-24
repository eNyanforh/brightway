CREATE TABLE "ScholarshipInterview" (
 "id" TEXT NOT NULL PRIMARY KEY, "applicationId" TEXT NOT NULL REFERENCES "OpportunityApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "status" VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED', "startsAt" TIMESTAMP(3) NOT NULL, "durationMinutes" INTEGER NOT NULL,
 "mode" VARCHAR(16) NOT NULL, "instructions" VARCHAR(1000) NOT NULL,
 "applicantMessage" VARCHAR(500) NOT NULL DEFAULT '', "internalNotes" VARCHAR(2000) NOT NULL DEFAULT '',
 "outcomeMessage" VARCHAR(1000) NOT NULL DEFAULT '', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ScholarshipInterview_status_check" CHECK ("status" IN ('SCHEDULED','CONFIRMED','RESCHEDULE_REQUESTED','DECLINED','CANCELLED','COMPLETED','NO_SHOW')),
 CONSTRAINT "ScholarshipInterview_duration_check" CHECK ("durationMinutes" BETWEEN 15 AND 180),
 CONSTRAINT "ScholarshipInterview_mode_check" CHECK ("mode" IN ('ONLINE','IN_PERSON','PHONE'))
);
CREATE INDEX "ScholarshipInterview_applicationId_createdAt_id_idx" ON "ScholarshipInterview"("applicationId","createdAt","id");
CREATE UNIQUE INDEX "ScholarshipInterview_one_active_idx" ON "ScholarshipInterview"("applicationId") WHERE "status" IN ('SCHEDULED','CONFIRMED','RESCHEDULE_REQUESTED');
CREATE TABLE "ScholarshipReference" (
 "id" TEXT NOT NULL PRIMARY KEY, "applicationId" TEXT NOT NULL REFERENCES "OpportunityApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "refereeId" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING', "version" INTEGER NOT NULL DEFAULT 1,
 "relationship" VARCHAR(150) NOT NULL DEFAULT '', "statement" VARCHAR(4000) NOT NULL DEFAULT '',
 "expiresAt" TIMESTAMP(3) NOT NULL, "respondedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ScholarshipReference_status_check" CHECK ("status" IN ('PENDING','SUBMITTED','DECLINED','REVOKED')),
 CONSTRAINT "ScholarshipReference_response_check" CHECK (("status" IN ('PENDING','REVOKED') AND "respondedAt" IS NULL AND "statement" = '' AND "relationship" = '') OR
 ("status" = 'DECLINED' AND "respondedAt" IS NOT NULL AND "statement" = '' AND "relationship" = '') OR
 ("status" = 'SUBMITTED' AND "respondedAt" IS NOT NULL AND length(trim("statement")) > 0 AND length(trim("relationship")) > 0))
);
CREATE UNIQUE INDEX "ScholarshipReference_applicationId_refereeId_key" ON "ScholarshipReference"("applicationId","refereeId");
CREATE INDEX "ScholarshipReference_refereeId_createdAt_id_idx" ON "ScholarshipReference"("refereeId","createdAt","id");
CREATE TABLE "ScholarshipAward" (
 "id" TEXT NOT NULL PRIMARY KEY, "applicationId" TEXT NOT NULL REFERENCES "OpportunityApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "status" VARCHAR(16) NOT NULL DEFAULT 'OFFERED', "amount" DECIMAL(14,2), "currency" VARCHAR(3),
 "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "responseDeadline" TIMESTAMP(3),
 "respondedAt" TIMESTAMP(3), "closedAt" TIMESTAMP(3), "message" VARCHAR(1000) NOT NULL DEFAULT '', "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "ScholarshipAward_status_check" CHECK ("status" IN ('OFFERED','ACCEPTED','DECLINED','EXPIRED','CANCELLED','COMPLETED')),
 CONSTRAINT "ScholarshipAward_amount_check" CHECK (("amount" IS NULL AND "currency" IS NULL) OR ("amount" IS NOT NULL AND "amount" > 0 AND "currency" IS NOT NULL AND "currency" IN ('USD','LRD','EUR','GBP'))),
 CONSTRAINT "ScholarshipAward_deadline_check" CHECK ("responseDeadline" IS NULL OR "responseDeadline" > "offeredAt")
);
CREATE UNIQUE INDEX "ScholarshipAward_applicationId_key" ON "ScholarshipAward"("applicationId");
CREATE INDEX "ScholarshipAward_status_responseDeadline_idx" ON "ScholarshipAward"("status","responseDeadline");
CREATE TABLE "ScholarshipDisbursement" (
 "id" TEXT NOT NULL PRIMARY KEY, "awardId" TEXT NOT NULL REFERENCES "ScholarshipAward"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "kind" VARCHAR(16) NOT NULL, "amount" DECIMAL(14,2), "currency" VARCHAR(3), "reference" VARCHAR(120) NOT NULL,
 "description" VARCHAR(500) NOT NULL, "fulfilledAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "voidedAt" TIMESTAMP(3), "voidReason" VARCHAR(500) NOT NULL DEFAULT '',
 CONSTRAINT "ScholarshipDisbursement_kind_check" CHECK (("kind" = 'CASH' AND "amount" IS NOT NULL AND "amount" > 0 AND "currency" IS NOT NULL AND "currency" IN ('USD','LRD','EUR','GBP')) OR ("kind" = 'IN_KIND' AND "amount" IS NULL AND "currency" IS NULL)),
 CONSTRAINT "ScholarshipDisbursement_void_check" CHECK (("voidedAt" IS NULL AND "voidReason" = '') OR ("voidedAt" IS NOT NULL AND length(trim("voidReason")) > 0))
);
CREATE UNIQUE INDEX "ScholarshipDisbursement_awardId_reference_key" ON "ScholarshipDisbursement"("awardId","reference");
CREATE INDEX "ScholarshipDisbursement_awardId_createdAt_id_idx" ON "ScholarshipDisbursement"("awardId","createdAt","id");
CREATE TABLE "ScholarshipWorkflowEvent" (
 "id" TEXT NOT NULL PRIMARY KEY, "applicationId" TEXT NOT NULL REFERENCES "OpportunityApplication"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "actorId" TEXT NOT NULL, "kind" VARCHAR(50) NOT NULL, "message" VARCHAR(1000) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ScholarshipWorkflowEvent_applicationId_createdAt_id_idx" ON "ScholarshipWorkflowEvent"("applicationId","createdAt","id");

-- Existing Phase 1 selections remain allocated and become response-pending
-- offers without a retroactive deadline. Historical terms are used if present.
WITH selected AS (
 SELECT a.id, COALESCE(a."opportunitySnapshot"->'details', o.details) AS terms,
 COALESCE((SELECT max(e."createdAt") FROM "OpportunityApplicationEvent" e WHERE e."applicationId"=a.id AND e."toStatus"='SELECTED'), a."submittedAt", a."createdAt") AS offered
 FROM "OpportunityApplication" a JOIN "Opportunity" o ON o.id=a."opportunityId"
 WHERE a.status='SELECTED' AND o.type='SCHOLARSHIP'
), valued AS (
 SELECT *, CASE WHEN terms->>'fundingType'='FIXED_AMOUNT' AND terms->>'currency' IN ('USD','LRD','EUR','GBP')
 AND jsonb_typeof(terms->'value')='number' THEN ROUND((terms->>'value')::numeric,2) ELSE NULL END AS amount
 FROM selected
)
INSERT INTO "ScholarshipAward" ("id","applicationId","amount","currency","offeredAt","updatedAt")
SELECT gen_random_uuid()::text, id, CASE WHEN amount BETWEEN 0.01 AND 1000000000 THEN amount ELSE NULL END,
 CASE WHEN amount BETWEEN 0.01 AND 1000000000 THEN terms->>'currency' ELSE NULL END, offered, CURRENT_TIMESTAMP FROM valued;

CREATE FUNCTION "checkScholarshipLifecycleScope"() RETURNS trigger AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM "OpportunityApplication" a JOIN "Opportunity" o ON o.id=a."opportunityId"
 WHERE a.id=NEW."applicationId" AND o.type='SCHOLARSHIP' AND a."submittedAt" IS NOT NULL) THEN
  RAISE EXCEPTION 'Invalid scholarship lifecycle scope' USING ERRCODE='23514';
 END IF;
 IF TG_TABLE_NAME='ScholarshipReference' THEN
  IF EXISTS (SELECT 1 FROM "OpportunityApplication" a WHERE a.id=NEW."applicationId" AND a."applicantId"=NEW."refereeId") THEN
   RAISE EXCEPTION 'Applicant cannot be own referee' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "ScholarshipInterview_scope" BEFORE INSERT OR UPDATE OF "applicationId" ON "ScholarshipInterview" FOR EACH ROW EXECUTE FUNCTION "checkScholarshipLifecycleScope"();
CREATE TRIGGER "ScholarshipReference_scope" BEFORE INSERT OR UPDATE OF "applicationId","refereeId" ON "ScholarshipReference" FOR EACH ROW EXECUTE FUNCTION "checkScholarshipLifecycleScope"();
CREATE TRIGGER "ScholarshipAward_scope" BEFORE INSERT OR UPDATE OF "applicationId" ON "ScholarshipAward" FOR EACH ROW EXECUTE FUNCTION "checkScholarshipLifecycleScope"();
CREATE TRIGGER "ScholarshipWorkflowEvent_scope" BEFORE INSERT OR UPDATE OF "applicationId" ON "ScholarshipWorkflowEvent" FOR EACH ROW EXECUTE FUNCTION "checkScholarshipLifecycleScope"();
