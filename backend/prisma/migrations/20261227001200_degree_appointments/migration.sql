BEGIN;
CREATE TABLE "DegreeAppointment" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "membershipId" TEXT NOT NULL, "memberVersion" INTEGER NOT NULL,
 role TEXT NOT NULL, "facultyId" TEXT, "departmentId" TEXT, revoked BOOLEAN NOT NULL DEFAULT FALSE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ((role='DEAN' AND "facultyId" IS NOT NULL AND "departmentId" IS NULL)
     OR (role='HEAD' AND "departmentId" IS NOT NULL AND "facultyId" IS NULL)
     OR (role='DIRECTOR' AND "departmentId" IS NULL AND "facultyId" IS NULL)),
 FOREIGN KEY ("campusId","membershipId") REFERENCES "OrganizationMembership"("organizationId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","facultyId") REFERENCES "DegreeFaculty"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY ("campusId","departmentId") REFERENCES "DegreeDepartment"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX degree_appointments ON "DegreeAppointment" ("campusId","membershipId",revoked);
CREATE UNIQUE INDEX degree_active_appointment ON "DegreeAppointment" ("campusId",role,COALESCE("departmentId","facultyId",'')) WHERE NOT revoked;
COMMIT;
