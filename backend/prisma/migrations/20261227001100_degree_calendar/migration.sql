CREATE TABLE "DegreeWindow" (
 id TEXT PRIMARY KEY, "campusId" TEXT NOT NULL, "termId" TEXT NOT NULL,
 name TEXT NOT NULL, category TEXT NOT NULL CHECK(category IN ('ADD_DROP','TEACHING','HOLIDAY','EXAM','RESULTS')),
 "start" TIMESTAMP(3) NOT NULL, "end" TIMESTAMP(3) NOT NULL,
 cancelled BOOLEAN NOT NULL DEFAULT FALSE, CHECK ("start"<"end"),
 FOREIGN KEY ("campusId","termId") REFERENCES "DegreeTerm"("campusId",id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX degree_dates ON "DegreeWindow" ("campusId","termId",category,"start","end");
