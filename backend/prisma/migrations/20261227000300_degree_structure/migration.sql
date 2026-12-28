BEGIN;
ALTER TABLE "VirtualCampus" DROP CONSTRAINT "VirtualCampus_enabledEngines_check";
ALTER TABLE "VirtualCampus" ADD CONSTRAINT "VirtualCampus_enabledEngines_check" CHECK (
  "enabledEngines" IN ('{GRADE_SCHOOL}','{TVET}','{HIGHER_EDUCATION}','{GRADE_SCHOOL,TVET}',
  '{GRADE_SCHOOL,HIGHER_EDUCATION}','{TVET,HIGHER_EDUCATION}','{GRADE_SCHOOL,TVET,HIGHER_EDUCATION}')
  AND engine = ANY("enabledEngines"));
ALTER TABLE "CampusPermissionGrant" DROP CONSTRAINT "CampusPermissionGrant_scope_check";
ALTER TABLE "CampusPermissionGrant" ADD CONSTRAINT "CampusPermissionGrant_scope_check" CHECK (
  (scope='CAMPUS' AND permission IN ('organization.campus.manage','organization.campus.announcements.manage','organization.campus.billing.manage')) OR
  (scope IN ('GRADE_SCHOOL','TVET','HIGHER_EDUCATION') AND permission IN ('organization.campus.academics.manage','organization.campus.teach')) OR
  (scope='HIGHER_EDUCATION' AND permission='organization.campus.register'));

CREATE TABLE "DegreeSettings" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "subtype" TEXT NOT NULL,
  "timezone" TEXT NOT NULL,
  "prefix" TEXT NOT NULL,
  "width" INTEGER NOT NULL,
  "includeYear" BOOLEAN NOT NULL,
  "sequence" INTEGER NOT NULL,
  "maxCredits" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId"),
  CHECK (width BETWEEN 3 AND 12 AND sequence>0 AND "maxCredits">0)
);
CREATE TRIGGER "DegreeSettings_identity" BEFORE UPDATE ON "DegreeSettings" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeFaculty" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "archived" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","code")
);
CREATE TRIGGER "DegreeFaculty_identity" BEFORE UPDATE ON "DegreeFaculty" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeDepartment" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "facultyId" TEXT,
  FOREIGN KEY ("campusId","facultyId") REFERENCES "DegreeFaculty"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "archived" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","code")
);
CREATE TRIGGER "DegreeDepartment_identity" BEFORE UPDATE ON "DegreeDepartment" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeProgram" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "departmentId" TEXT,
  FOREIGN KEY ("campusId","departmentId") REFERENCES "DegreeDepartment"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "qualification" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "credits" INTEGER NOT NULL,
  "duration" TEXT NOT NULL,
  "requirements" TEXT NOT NULL,
  "graduation" TEXT NOT NULL,
  "archived" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","code"),
  CHECK (credits>0)
);
CREATE TRIGGER "DegreeProgram_identity" BEFORE UPDATE ON "DegreeProgram" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeCurriculum" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "programId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","programId") REFERENCES "DegreeProgram"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "revision" INTEGER NOT NULL,
  "level" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","programId","revision","level"),
  CHECK (revision>0)
);
CREATE TRIGGER "DegreeCurriculum_identity" BEFORE UPDATE ON "DegreeCurriculum" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeYear" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "name" TEXT NOT NULL,
  "start" TIMESTAMP(3) NOT NULL,
  "end" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","name"),
  CHECK ("end">start)
);
CREATE TRIGGER "DegreeYear_identity" BEFORE UPDATE ON "DegreeYear" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeTerm" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "name" TEXT NOT NULL,
  "yearId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","yearId") REFERENCES "DegreeYear"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "start" TIMESTAMP(3) NOT NULL,
  "end" TIMESTAMP(3) NOT NULL,
  "opens" TIMESTAMP(3) NOT NULL,
  "closes" TIMESTAMP(3) NOT NULL,
  "closed" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","yearId","name"),
  CHECK ("end">start AND opens<closes AND closes<="end")
);
CREATE TRIGGER "DegreeTerm_identity" BEFORE UPDATE ON "DegreeTerm" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeCourse" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "curriculumId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","curriculumId") REFERENCES "DegreeCurriculum"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "objectives" TEXT NOT NULL,
  "credits" INTEGER NOT NULL,
  "hours" INTEGER NOT NULL,
  "elective" BOOLEAN NOT NULL,
  "published" BOOLEAN NOT NULL,
  "archived" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","curriculumId","code"),
  CHECK (credits>0 AND hours>0)
);
CREATE TRIGGER "DegreeCourse_identity" BEFORE UPDATE ON "DegreeCourse" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeStudent" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "accountId" TEXT NOT NULL,
  FOREIGN KEY ("accountId") REFERENCES "Account"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "number" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "curriculumId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","curriculumId") REFERENCES "DegreeCurriculum"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","accountId"),
  UNIQUE ("campusId","number")
);
CREATE TRIGGER "DegreeStudent_identity" BEFORE UPDATE ON "DegreeStudent" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeOffering" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "courseId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","courseId") REFERENCES "DegreeCourse"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "termId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","termId") REFERENCES "DegreeTerm"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "section" TEXT NOT NULL,
  "teacherId" TEXT NOT NULL,
  FOREIGN KEY ("teacherId") REFERENCES "Account"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "capacity" INTEGER NOT NULL,
  "mode" TEXT NOT NULL,
  "room" TEXT NOT NULL,
  "weekday" INTEGER NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  "archived" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","termId","courseId","section"),
  CHECK (capacity>0 AND weekday BETWEEN 1 AND 7 AND "startMinute">=0 AND "startMinute"<"endMinute" AND "endMinute"<=1440)
);
CREATE TRIGGER "DegreeOffering_identity" BEFORE UPDATE ON "DegreeOffering" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeEnrollment" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "offeringId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "studentId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","studentId") REFERENCES "DegreeStudent"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","offeringId","studentId")
);
CREATE TRIGGER "DegreeEnrollment_identity" BEFORE UPDATE ON "DegreeEnrollment" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeModule" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "offeringId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "published" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","offeringId","position")
);
CREATE TRIGGER "DegreeModule_identity" BEFORE UPDATE ON "DegreeModule" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeLesson" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "moduleId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","moduleId") REFERENCES "DegreeModule"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "published" BOOLEAN NOT NULL,
  "minutes" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","moduleId","position")
);
CREATE TRIGGER "DegreeLesson_identity" BEFORE UPDATE ON "DegreeLesson" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeProgress" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "lessonId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","lessonId") REFERENCES "DegreeLesson"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "studentId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","studentId") REFERENCES "DegreeStudent"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","lessonId","studentId")
);
CREATE TRIGGER "DegreeProgress_identity" BEFORE UPDATE ON "DegreeProgress" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreePost" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "offeringId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL,
  FOREIGN KEY ("authorId") REFERENCES "Account"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "hidden" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER "DegreePost_identity" BEFORE UPDATE ON "DegreePost" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();

CREATE TABLE "DegreeAttendance" (
  "id" TEXT PRIMARY KEY,
  "campusId" TEXT NOT NULL,
  engine "CampusEngine" NOT NULL DEFAULT 'HIGHER_EDUCATION' CHECK (engine='HIGHER_EDUCATION'),
  FOREIGN KEY ("campusId",engine) REFERENCES "CampusEngineConfiguration"("campusId",engine) ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("campusId",id),
  "offeringId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "studentId" TEXT NOT NULL,
  FOREIGN KEY ("campusId","studentId") REFERENCES "DegreeStudent"("campusId",id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "heldOn" TEXT NOT NULL,
  "mark" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("campusId","offeringId","studentId","heldOn")
);
CREATE TRIGGER "DegreeAttendance_identity" BEFORE UPDATE ON "DegreeAttendance" FOR EACH ROW EXECUTE FUNCTION campus_scoped_identity_guard();
CREATE FUNCTION degree_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.number<>OLD.number OR NEW."accountId"<>OLD."accountId" THEN RAISE EXCEPTION 'Immutable student identity'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER degree_number BEFORE UPDATE ON "DegreeStudent" FOR EACH ROW EXECUTE FUNCTION degree_identity_guard();
CREATE INDEX degree_roster ON "DegreeEnrollment" ("campusId","studentId",status);
CREATE INDEX degree_staff ON "DegreeOffering" ("campusId","teacherId",archived);
CREATE INDEX degree_posts ON "DegreePost" ("campusId","offeringId","createdAt");
COMMIT;
