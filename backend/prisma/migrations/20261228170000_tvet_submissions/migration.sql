-- AlterTable
ALTER TABLE "TvetAssessment" ADD COLUMN     "deadline" TIMESTAMP(3),
ADD COLUMN     "instructions" TEXT;

-- CreateTable
CREATE TABLE "TvetSubmission" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "enrolmentId" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "answer" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TvetSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TvetSubmission_campusId_enrolmentId_idx" ON "TvetSubmission"("campusId", "enrolmentId");

-- CreateIndex
CREATE UNIQUE INDEX "TvetSubmission_assessmentId_enrolmentId_revision_key" ON "TvetSubmission"("assessmentId", "enrolmentId", "revision");

-- AddForeignKey
ALTER TABLE "TvetSubmission" ADD CONSTRAINT "TvetSubmission_campusId_assessmentId_fkey" FOREIGN KEY ("campusId", "assessmentId") REFERENCES "TvetAssessment"("campusId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "TvetSubmission" ADD CONSTRAINT "TvetSubmission_campusId_enrolmentId_fkey" FOREIGN KEY ("campusId", "enrolmentId") REFERENCES "TvetEnrolment"("campusId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "TvetAssessment" ADD CHECK (("deadline" IS NULL) = ("instructions" IS NULL));
ALTER TABLE "TvetSubmission" ADD CHECK (revision > 0 AND length(trim(answer)) BETWEEN 1 AND 8000);
CREATE FUNCTION tvet_protect_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'TvetAssessment' THEN
    IF (NEW.instructions, NEW.deadline) IS NOT DISTINCT FROM (OLD.instructions, OLD.deadline) THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Published TVET work is immutable';
END;
$$;
CREATE TRIGGER tvet_task_content BEFORE UPDATE ON "TvetAssessment" FOR EACH ROW EXECUTE FUNCTION tvet_protect_assignment();
CREATE TRIGGER tvet_attempt_history BEFORE UPDATE OR DELETE ON "TvetSubmission" FOR EACH ROW EXECUTE FUNCTION tvet_protect_assignment();
