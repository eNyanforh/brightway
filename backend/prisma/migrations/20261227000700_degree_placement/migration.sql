BEGIN;
ALTER TABLE "DegreeProgram" ADD COLUMN "sourceId" TEXT,
 ADD FOREIGN KEY ("campusId","sourceId") REFERENCES "Program"("organizationId",id) ON UPDATE RESTRICT ON DELETE RESTRICT;
CREATE INDEX "DegreeProgram_campusId_sourceId_idx" ON "DegreeProgram"("campusId","sourceId");
ALTER TABLE "DegreeStudent" ADD COLUMN "admissionId" TEXT UNIQUE REFERENCES "AdmissionApplication"(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
CREATE FUNCTION degree_placement_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='DegreeProgram' THEN
   IF NEW."sourceId" IS DISTINCT FROM OLD."sourceId" THEN RAISE EXCEPTION 'Program mapping is permanent' USING ERRCODE='23514'; END IF;
   RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' THEN
   IF NEW."admissionId" IS DISTINCT FROM OLD."admissionId" THEN RAISE EXCEPTION 'Placement is permanent' USING ERRCODE='23514'; END IF;
   RETURN NEW;
 END IF;
 IF NEW."admissionId" IS NULL THEN RETURN NEW; END IF;
 PERFORM 1 FROM "AdmissionApplication" WHERE id=NEW."admissionId" FOR UPDATE;
 IF TG_TABLE_NAME='DegreeStudent' THEN
   PERFORM 1 FROM "AdmissionApplication" a JOIN "AdmissionCycle" c ON c.id=a."cycleId"
    JOIN "DegreeProgram" p ON p."campusId"=c."organizationId" AND p."sourceId"=c."programId"
    JOIN "DegreeCurriculum" r ON r."programId"=p.id AND r."campusId"=p."campusId"
    WHERE a.id=NEW."admissionId" AND a.status='ACCEPTED' AND a."withdrawnAt" IS NULL
      AND c.status<>'CANCELLED' AND c."organizationId"=NEW."campusId" AND a."applicantId"=NEW."accountId"
      AND r.id=NEW."curriculumId" AND NOT p.archived FOR SHARE OF c,p,r;
   IF NOT FOUND OR EXISTS(SELECT 1 FROM "GradeSchoolRegistration" WHERE "admissionId"=NEW."admissionId")
     OR EXISTS(SELECT 1 FROM "TvetEnrolment" WHERE "admissionId"=NEW."admissionId")
     THEN RAISE EXCEPTION 'Invalid admission placement' USING ERRCODE='23514'; END IF;
 ELSIF EXISTS(SELECT 1 FROM "DegreeStudent" WHERE "admissionId"=NEW."admissionId") THEN
   RAISE EXCEPTION 'Already placed in degree program' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER degree_mapping BEFORE UPDATE ON "DegreeProgram" FOR EACH ROW EXECUTE FUNCTION degree_placement_guard();
CREATE TRIGGER degree_placement BEFORE INSERT OR UPDATE ON "DegreeStudent" FOR EACH ROW EXECUTE FUNCTION degree_placement_guard();
CREATE TRIGGER school_placement BEFORE INSERT ON "GradeSchoolRegistration" FOR EACH ROW EXECUTE FUNCTION degree_placement_guard();
CREATE TRIGGER training_placement BEFORE INSERT ON "TvetEnrolment" FOR EACH ROW EXECUTE FUNCTION degree_placement_guard();
COMMIT;
