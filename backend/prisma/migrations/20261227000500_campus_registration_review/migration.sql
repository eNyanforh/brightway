BEGIN;
ALTER TABLE "DegreeEnrollment" ADD COLUMN "requestId" TEXT,
  ADD CONSTRAINT "degree_pending_request" CHECK ((status = 'PENDING') = ("requestId" IS NOT NULL));
CREATE UNIQUE INDEX "DegreeEnrollment_requestId_key" ON "DegreeEnrollment" ("requestId");
CREATE INDEX "degree_pending_queue" ON "DegreeEnrollment" ("campusId", status, "createdAt");
COMMIT;
