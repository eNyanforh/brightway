CREATE TABLE "PeopleDismissal" (
  "viewerId" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "candidateId" TEXT NOT NULL REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("viewerId", "candidateId"),
  CHECK ("viewerId" <> "candidateId")
);
CREATE INDEX "PeopleDismissal_candidateId_idx" ON "PeopleDismissal" ("candidateId");
