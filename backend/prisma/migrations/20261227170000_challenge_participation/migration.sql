-- CreateTable
CREATE TABLE "ChallengeEntry" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "leader" TEXT NOT NULL,
    "team" TEXT,
    "description" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "reviewer" TEXT,
    "message" TEXT NOT NULL DEFAULT '',
    "round" INTEGER NOT NULL DEFAULT 1,
    "project" JSONB NOT NULL DEFAULT '{}',
    "submitted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChallengeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChallengeSeat" (
    "opportunityId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "declaration" JSONB NOT NULL DEFAULT '{}',
    "consent" INTEGER,

    CONSTRAINT "ChallengeSeat_pkey" PRIMARY KEY ("entryId","accountId")
);

-- CreateTable
CREATE TABLE "ChallengeChange" (
    "entryId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChallengeChange_pkey" PRIMARY KEY ("entryId","version")
);

-- CreateTable
CREATE TABLE "ChallengeAsset" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChallengeAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChallengeEntry_opportunityId_state_createdAt_id_idx" ON "ChallengeEntry"("opportunityId", "state", "createdAt", "id");

-- CreateIndex
CREATE INDEX "ChallengeEntry_reviewer_opportunityId_idx" ON "ChallengeEntry"("reviewer", "opportunityId");

-- CreateIndex
CREATE UNIQUE INDEX "ChallengeEntry_opportunityId_id_key" ON "ChallengeEntry"("opportunityId", "id");

-- CreateIndex
CREATE INDEX "ChallengeSeat_accountId_state_idx" ON "ChallengeSeat"("accountId", "state");

-- CreateIndex
CREATE INDEX "ChallengeAsset_entryId_purpose_owner_idx" ON "ChallengeAsset"("entryId", "purpose", "owner");

-- AddForeignKey
ALTER TABLE "ChallengeEntry" ADD CONSTRAINT "ChallengeEntry_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeSeat" ADD CONSTRAINT "ChallengeSeat_opportunityId_entryId_fkey" FOREIGN KEY ("opportunityId", "entryId") REFERENCES "ChallengeEntry"("opportunityId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeSeat" ADD CONSTRAINT "ChallengeSeat_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeChange" ADD CONSTRAINT "ChallengeChange_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ChallengeEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChallengeAsset" ADD CONSTRAINT "ChallengeAsset_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ChallengeEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE UNIQUE INDEX "ChallengeSeat_one_active_entry" ON "ChallengeSeat"("opportunityId","accountId") WHERE state='ACTIVE';
ALTER TABLE "ChallengeSeat" ADD CHECK(state IN ('ACTIVE','INVITED','DECLINED','LEFT','REMOVED','CANCELLED','ENDED'));
ALTER TABLE "ChallengeEntry" ADD CHECK(state IN ('DRAFT','WAITLIST','PENDING','RETURNED','APPROVED','WITHDRAWN','REJECTED','DISQUALIFIED')),
 ADD CHECK(round BETWEEN 1 AND 12 AND version>0);
CREATE UNIQUE INDEX "ChallengeEntry_active_name" ON "ChallengeEntry"("opportunityId",lower(team)) WHERE state NOT IN ('WITHDRAWN','REJECTED','DISQUALIFIED');
