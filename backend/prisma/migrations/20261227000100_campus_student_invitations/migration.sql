BEGIN;
CREATE TABLE "CampusStudentInvitation" (
  id TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL,
  "senderId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "recipientId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  state "OrganizationInvitationState" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("campusId", engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ("senderId" <> "recipientId" AND "expiresAt" > "createdAt")
);
CREATE UNIQUE INDEX "CampusStudentInvitation_pending" ON "CampusStudentInvitation" ("campusId",engine,"recipientId") WHERE state='PENDING';
CREATE INDEX "CampusStudentInvitation_recipientId_campusId_state_idx" ON "CampusStudentInvitation" ("recipientId","campusId",state);
CREATE INDEX "CampusStudentInvitation_campusId_engine_createdAt_idx" ON "CampusStudentInvitation" ("campusId",engine,"createdAt");
COMMIT;
