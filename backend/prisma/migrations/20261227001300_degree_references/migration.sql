ALTER TABLE "DegreeLesson" ADD COLUMN "resourceTitle" VARCHAR(150),
 ADD COLUMN "resourceUrl" VARCHAR(500),
 ADD CHECK (("resourceTitle" IS NULL) = ("resourceUrl" IS NULL));
