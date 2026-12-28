BEGIN;
ALTER TABLE "DegreePost"
 ADD COLUMN "parentId" TEXT,
 ADD COLUMN locked BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN pinned BOOLEAN NOT NULL DEFAULT FALSE,
 ADD UNIQUE ("campusId","offeringId",id),
 ADD CHECK ("parentId" IS NULL OR (kind='DISCUSSION' AND "parentId"<>id AND NOT locked)),
 ADD CHECK (NOT pinned OR kind='ANNOUNCEMENT');
ALTER TABLE "DegreePost" ADD FOREIGN KEY ("campusId","offeringId","parentId")
 REFERENCES "DegreePost" ("campusId","offeringId",id) ON UPDATE RESTRICT ON DELETE RESTRICT;
CREATE INDEX degree_replies ON "DegreePost" ("campusId","offeringId","parentId","createdAt");
CREATE TABLE "DegreeReport" (
 id TEXT PRIMARY KEY,
 "campusId" TEXT NOT NULL, "postId" TEXT NOT NULL,
 "reporterId" TEXT NOT NULL REFERENCES "Account"(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
 category TEXT NOT NULL CHECK (category IN ('HARASSMENT','PRIVACY','SPAM','OTHER')),
 reviewed BOOLEAN NOT NULL DEFAULT FALSE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("campusId","postId","reporterId"),
 FOREIGN KEY ("campusId","postId") REFERENCES "DegreePost" ("campusId",id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
COMMIT;
