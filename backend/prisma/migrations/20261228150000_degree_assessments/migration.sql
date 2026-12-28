-- CreateTable
CREATE TABLE "DegreeTask" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "maximum" INTEGER NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DegreeTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DegreeAttempt" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "answer" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DegreeAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DegreeMark" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "attempt" INTEGER NOT NULL,
    "points" INTEGER NOT NULL,
    "feedback" TEXT NOT NULL,
    "released" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DegreeMark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DegreeResult" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "earned" INTEGER NOT NULL,
    "maximum" INTEGER NOT NULL,
    "grade" TEXT NOT NULL,
    "gradePoints" TEXT NOT NULL,
    "scale" TEXT NOT NULL,
    "markIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DegreeResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DegreeTask_campusId_offeringId_id_key" ON "DegreeTask"("campusId", "offeringId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DegreeAttempt_taskId_studentId_revision_key" ON "DegreeAttempt"("taskId", "studentId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "DegreeMark_taskId_studentId_revision_key" ON "DegreeMark"("taskId", "studentId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "DegreeResult_campusId_offeringId_studentId_revision_key" ON "DegreeResult"("campusId", "offeringId", "studentId", "revision");

-- AddForeignKey
ALTER TABLE "DegreeTask" ADD CONSTRAINT "DegreeTask_campusId_offeringId_fkey" FOREIGN KEY ("campusId", "offeringId") REFERENCES "DegreeOffering"("campusId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DegreeAttempt" ADD CONSTRAINT "DegreeAttempt_campusId_offeringId_taskId_fkey" FOREIGN KEY ("campusId", "offeringId", "taskId") REFERENCES "DegreeTask"("campusId", "offeringId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DegreeAttempt" ADD CONSTRAINT "DegreeAttempt_campusId_offeringId_studentId_fkey" FOREIGN KEY ("campusId", "offeringId", "studentId") REFERENCES "DegreeEnrollment"("campusId", "offeringId", "studentId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DegreeMark" ADD CONSTRAINT "DegreeMark_campusId_offeringId_taskId_fkey" FOREIGN KEY ("campusId", "offeringId", "taskId") REFERENCES "DegreeTask"("campusId", "offeringId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DegreeMark" ADD CONSTRAINT "DegreeMark_campusId_offeringId_studentId_fkey" FOREIGN KEY ("campusId", "offeringId", "studentId") REFERENCES "DegreeEnrollment"("campusId", "offeringId", "studentId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DegreeResult" ADD CONSTRAINT "DegreeResult_campusId_offeringId_studentId_fkey" FOREIGN KEY ("campusId", "offeringId", "studentId") REFERENCES "DegreeEnrollment"("campusId", "offeringId", "studentId") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "DegreeTask" ADD CHECK ("maximum" BETWEEN 1 AND 10000 AND kind IN ('ASSIGNMENT','EXAM','QUIZ'));
ALTER TABLE "DegreeAttempt" ADD CHECK (revision > 0 AND length(trim(answer)) > 0);
ALTER TABLE "DegreeMark" ADD CHECK (revision > 0 AND attempt >= 0 AND points >= 0);
ALTER TABLE "DegreeResult" ADD CHECK (revision > 0 AND maximum > 0 AND earned BETWEEN 0 AND maximum AND (revision = 1 OR length(trim(reason)) > 0));

CREATE FUNCTION degree_prevent_record_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Degree assessment records are append-only';
END;
$$;
CREATE TRIGGER immutable_task BEFORE UPDATE OR DELETE ON "DegreeTask" FOR EACH ROW EXECUTE FUNCTION degree_prevent_record_change();
CREATE TRIGGER immutable_attempt BEFORE UPDATE OR DELETE ON "DegreeAttempt" FOR EACH ROW EXECUTE FUNCTION degree_prevent_record_change();
CREATE TRIGGER immutable_mark BEFORE UPDATE OR DELETE ON "DegreeMark" FOR EACH ROW EXECUTE FUNCTION degree_prevent_record_change();
CREATE TRIGGER immutable_result BEFORE UPDATE OR DELETE ON "DegreeResult" FOR EACH ROW EXECUTE FUNCTION degree_prevent_record_change();
