BEGIN;
ALTER TABLE "DegreeCourse" ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>0);
ALTER TABLE "DegreeOffering" ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>0);
CREATE TABLE "DegreeRevision" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "courseId" TEXT NOT NULL, revision INTEGER NOT NULL,
 snapshot JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE("campusId","courseId",revision),
 FOREIGN KEY ("campusId","courseId") REFERENCES "DegreeCourse"("campusId",id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
COMMIT;
