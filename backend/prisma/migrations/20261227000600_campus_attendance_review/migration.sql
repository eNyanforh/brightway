ALTER TABLE "DegreeAttendance"
  ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  ADD COLUMN "finalizedAt" TIMESTAMP(3);
