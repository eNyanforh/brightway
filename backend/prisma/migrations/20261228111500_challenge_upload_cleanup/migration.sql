CREATE TABLE "ChallengeUploadCleanup" (
  "id" UUID PRIMARY KEY,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "retryAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "ChallengeUploadCleanup_retryAt_idx" ON "ChallengeUploadCleanup"("retryAt");
