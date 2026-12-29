CREATE TABLE "DegreeDuty" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "offeringId" TEXT NOT NULL, "membershipId" TEXT NOT NULL,
 "memberVersion" INTEGER NOT NULL, role TEXT NOT NULL CHECK(role IN ('ASSISTANT','EXAM_OFFICER')),
 revoked BOOLEAN NOT NULL DEFAULT FALSE,
 FOREIGN KEY ("campusId","membershipId") REFERENCES "OrganizationMembership"("organizationId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX degree_current_duty ON "DegreeDuty" ("campusId","membershipId","offeringId",role) WHERE NOT revoked;
CREATE TABLE "DegreeSitting" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "offeringId" TEXT NOT NULL, name TEXT NOT NULL,
 "start" TIMESTAMP(3) NOT NULL, "end" TIMESTAMP(3) NOT NULL, room TEXT NOT NULL,
 cancelled BOOLEAN NOT NULL DEFAULT FALSE, CHECK ("start"<"end"),
 FOREIGN KEY ("campusId","offeringId") REFERENCES "DegreeOffering"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX degree_sittings ON "DegreeSitting" ("campusId","start","end");
