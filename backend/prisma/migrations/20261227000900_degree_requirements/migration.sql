BEGIN;
CREATE TABLE "DegreeRequirement" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "courseId" TEXT NOT NULL, "requiredId" TEXT NOT NULL,
 concurrent BOOLEAN NOT NULL, CHECK ("courseId"<>"requiredId"),
 UNIQUE ("campusId","courseId","requiredId"),
 FOREIGN KEY ("campusId","courseId") REFERENCES "DegreeCourse"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","requiredId") REFERENCES "DegreeCourse"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX degree_required_by ON "DegreeRequirement" ("campusId","requiredId");
CREATE TABLE "DegreePriorCredit" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "courseId" TEXT NOT NULL, "studentId" TEXT NOT NULL,
 evidence TEXT NOT NULL, credits INTEGER NOT NULL CHECK(credits>0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("campusId","studentId","courseId"),
 FOREIGN KEY ("campusId","courseId") REFERENCES "DegreeCourse"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","studentId") REFERENCES "DegreeStudent"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
COMMIT;
