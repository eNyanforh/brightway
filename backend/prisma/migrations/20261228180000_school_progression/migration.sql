-- AlterTable
ALTER TABLE "GradeSchoolRegistration" ADD COLUMN     "previousPeriodId" TEXT,
ADD COLUMN     "progression" TEXT;

-- AddForeignKey
ALTER TABLE "GradeSchoolRegistration" ADD CONSTRAINT "GradeSchoolRegistration_campusId_studentId_previousPeriodI_fkey" FOREIGN KEY ("campusId", "studentId", "previousPeriodId") REFERENCES "GradeSchoolRegistration"("campusId", "studentId", "periodId") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "GradeSchoolRegistration" ADD CONSTRAINT "school_progression_valid" CHECK (
  ("previousPeriodId" IS NULL AND progression IS NULL) OR
  ("previousPeriodId" IS NOT NULL AND "previousPeriodId" <> "periodId" AND source='RETURNING'
   AND progression IS NOT NULL AND progression IN ('CONTINUE','PROMOTE','REPEAT','TRANSFER'))
);
CREATE FUNCTION school_progression_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW."previousPeriodId",NEW.progression) IS DISTINCT FROM (OLD."previousPeriodId",OLD.progression)
      THEN RAISE EXCEPTION 'Registration progression is immutable'; END IF;
    RETURN NEW;
  END IF;
  IF NEW."previousPeriodId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "GradeSchoolRegistration" r
    JOIN "GradeSchoolPeriod" old_period ON old_period.id = r."periodId"
    JOIN "GradeSchoolPeriod" new_period ON new_period.id = NEW."periodId"
    WHERE r."campusId"=NEW."campusId" AND r."studentId"=NEW."studentId"
      AND r."periodId"=NEW."previousPeriodId" AND r."activatedAt" IS NOT NULL
      AND old_period."endsOn" < new_period."startsOn"
  ) THEN RAISE EXCEPTION 'Earlier activated placement required'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER school_progression_history BEFORE INSERT OR UPDATE ON "GradeSchoolRegistration"
FOR EACH ROW EXECUTE FUNCTION school_progression_guard();
