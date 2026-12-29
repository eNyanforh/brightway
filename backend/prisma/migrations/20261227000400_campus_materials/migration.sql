BEGIN;
CREATE TABLE "DegreeResource" (
  id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "lessonId" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL UNIQUE, "contentType" TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size BETWEEN 1 AND 5242880),
  archived BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("campusId","lessonId") REFERENCES "DegreeLesson"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "DegreeResource_campusId_lessonId_archived_idx" ON "DegreeResource" ("campusId","lessonId",archived);
CREATE TABLE "DegreeMeeting" (
  id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "offeringId" TEXT NOT NULL,
  url TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL,
  cancelled BOOLEAN NOT NULL DEFAULT false, CHECK ("startsAt"<"endsAt"),
  FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "DegreeMeeting_campusId_offeringId_startsAt_idx" ON "DegreeMeeting" ("campusId","offeringId","startsAt");
COMMIT;
