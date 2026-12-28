CREATE TABLE "DegreeException" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "offeringId" TEXT NOT NULL, "originalDate" TEXT NOT NULL,
 "start" TIMESTAMP(3), "end" TIMESTAMP(3), room TEXT,
 CHECK (("start" IS NULL AND "end" IS NULL AND room IS NULL) OR
        ("start" IS NOT NULL AND "end" IS NOT NULL AND room IS NOT NULL AND "start"<"end")),
 UNIQUE ("campusId","offeringId","originalDate"),
 FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX degree_changed_times ON "DegreeException"("campusId","start","end");
