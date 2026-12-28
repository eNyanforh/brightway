BEGIN;
ALTER TABLE "DegreeTerm" ADD COLUMN "gradingBands" TEXT;
CREATE TABLE "DegreeRegistration" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "studentId" TEXT NOT NULL, "termId" TEXT NOT NULL,
 "curriculumId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("campusId","studentId","termId"),
 FOREIGN KEY ("campusId","studentId") REFERENCES "DegreeStudent"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","termId") REFERENCES "DegreeTerm"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","curriculumId") REFERENCES "DegreeCurriculum"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX degree_registration_term ON "DegreeRegistration" ("campusId","termId");
INSERT INTO "DegreeRegistration"(id,"campusId","studentId","termId","curriculumId","createdAt")
 SELECT gen_random_uuid()::text,e."campusId",e."studentId",o."termId",c."curriculumId",min(e."createdAt")
 FROM "DegreeEnrollment" e JOIN "DegreeOffering" o ON o.id=e."offeringId" AND o."campusId"=e."campusId"
 JOIN "DegreeCourse" c ON c.id=o."courseId" AND c."campusId"=e."campusId"
 GROUP BY e."campusId",e."studentId",o."termId",c."curriculumId";
COMMIT;
