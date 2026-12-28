-- AlterTable
ALTER TABLE "GradeSchoolAssessment" ADD COLUMN     "deadline" TIMESTAMP(3),
ADD COLUMN     "instructions" TEXT;

-- AlterTable
ALTER TABLE "GradeSchoolScore" ADD COLUMN     "feedback" TEXT;

-- CreateTable
CREATE TABLE "GradeSchoolAttempt" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "answer" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GradeSchoolAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GradeSchoolAttempt_campusId_registrationId_idx" ON "GradeSchoolAttempt"("campusId", "registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "GradeSchoolAttempt_assessmentId_registrationId_revision_key" ON "GradeSchoolAttempt"("assessmentId", "registrationId", "revision");

-- AddForeignKey
ALTER TABLE "GradeSchoolAttempt" ADD CONSTRAINT "GradeSchoolAttempt_campusId_assessmentId_fkey" FOREIGN KEY ("campusId", "assessmentId") REFERENCES "GradeSchoolAssessment"("campusId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "GradeSchoolAttempt" ADD CONSTRAINT "GradeSchoolAttempt_campusId_registrationId_fkey" FOREIGN KEY ("campusId", "registrationId") REFERENCES "GradeSchoolRegistration"("campusId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "GradeSchoolAssessment" ADD CHECK (("deadline" IS NULL) = ("instructions" IS NULL));
ALTER TABLE "GradeSchoolAttempt" ADD CHECK (revision > 0 AND length(trim(answer)) BETWEEN 1 AND 8000);
CREATE FUNCTION school_protect_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'GradeSchoolAssessment' THEN
    IF (NEW.instructions, NEW.deadline) IS NOT DISTINCT FROM (OLD.instructions, OLD.deadline) THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Published school work is immutable';
END;
$$;
CREATE TRIGGER school_task_content BEFORE UPDATE ON "GradeSchoolAssessment" FOR EACH ROW EXECUTE FUNCTION school_protect_assignment();
CREATE TRIGGER school_attempt_history BEFORE UPDATE OR DELETE ON "GradeSchoolAttempt" FOR EACH ROW EXECUTE FUNCTION school_protect_assignment();
