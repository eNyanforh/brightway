-- CreateEnum
CREATE TYPE "InstitutionalAction" AS ENUM ('SCHEDULE', 'ISSUE', 'PAYMENT', 'REVERSE', 'CREDIT', 'CANCEL', 'GRANT', 'REVOKE');

-- CreateTable
CREATE TABLE "InstitutionalEntry" (
    "id" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "learnerId" TEXT,
    "sponsorId" TEXT,
    "engine" "CampusEngine" NOT NULL,
    "action" "InstitutionalAction" NOT NULL,
    "requestKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "parentId" TEXT,
    "currency" VARCHAR(3),
    "cents" BIGINT,
    "reference" TEXT,
    "details" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstitutionalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InstitutionalEntry_campusId_parentId_idx" ON "InstitutionalEntry"("campusId", "parentId");

-- CreateIndex
CREATE INDEX "InstitutionalEntry_campusId_engine_learnerId_createdAt_idx" ON "InstitutionalEntry"("campusId", "engine", "learnerId", "createdAt");

-- CreateIndex
CREATE INDEX "InstitutionalEntry_campusId_sponsorId_action_idx" ON "InstitutionalEntry"("campusId", "sponsorId", "action");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalEntry_campusId_id_key" ON "InstitutionalEntry"("campusId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalEntry_campusId_actorId_requestKey_key" ON "InstitutionalEntry"("campusId", "actorId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalEntry_campusId_reference_key" ON "InstitutionalEntry"("campusId", "reference");

-- AddForeignKey
ALTER TABLE "InstitutionalEntry" ADD CONSTRAINT "InstitutionalEntry_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "VirtualCampus"("organizationId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InstitutionalEntry" ADD CONSTRAINT "InstitutionalEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InstitutionalEntry" ADD CONSTRAINT "InstitutionalEntry_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InstitutionalEntry" ADD CONSTRAINT "InstitutionalEntry_sponsorId_fkey" FOREIGN KEY ("sponsorId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "InstitutionalEntry" ADD CONSTRAINT "InstitutionalEntry_campusId_parentId_fkey" FOREIGN KEY ("campusId", "parentId") REFERENCES "InstitutionalEntry"("campusId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE "InstitutionalEntry" ADD CONSTRAINT "institutional_shape" CHECK (
  ("action" IN ('SCHEDULE','ISSUE','CREDIT','PAYMENT','REVERSE') AND "cents" IS NOT NULL AND "cents" > 0 AND "currency" IS NOT NULL AND "currency" IN ('LRD','USD')
    OR "action" IN ('CANCEL','GRANT','REVOKE') AND "cents" IS NULL AND "currency" IS NULL)
  AND ("action" = 'SCHEDULE') = ("learnerId" IS NULL)
  AND ("action" IN ('SCHEDULE','GRANT')) = ("parentId" IS NULL)
  AND ("action" IN ('GRANT','REVOKE')) = ("sponsorId" IS NOT NULL)
  AND ("action" = 'PAYMENT') = ("reference" IS NOT NULL)
);
CREATE UNIQUE INDEX "institutional_single_void" ON "InstitutionalEntry" ("campusId","parentId","action")
  WHERE "action" IN ('REVERSE','CANCEL','REVOKE');
CREATE FUNCTION institutional_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Institutional history is immutable';
END;
$$;
CREATE TRIGGER "institutional_immutable" BEFORE UPDATE OR DELETE ON "InstitutionalEntry"
FOR EACH ROW EXECUTE FUNCTION institutional_history_guard();
