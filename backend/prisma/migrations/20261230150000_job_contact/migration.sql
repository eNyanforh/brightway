-- Existing submissions have no consent. Never backfill from Account.
CREATE TABLE "JobContact" (
  "applicationId" TEXT PRIMARY KEY REFERENCES "OpportunityApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL, "email" TEXT NOT NULL, "phone" TEXT NOT NULL, "preferred" TEXT NOT NULL,
  "consentAt" TIMESTAMP(3), "stoppedAt" TIMESTAMP(3)
);
CREATE TABLE "JobContactMessage" (
  "id" TEXT PRIMARY KEY,
  "applicationId" TEXT NOT NULL REFERENCES "JobContact"("applicationId") ON DELETE CASCADE ON UPDATE CASCADE,
  "senderId" TEXT NOT NULL, "employer" BOOLEAN NOT NULL, "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "JobContactMessage_applicationId_createdAt_idx" ON "JobContactMessage"("applicationId","createdAt");
