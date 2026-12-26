ALTER TABLE "Opportunity" ADD COLUMN "registrationClosed" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "approvalBy" TEXT;
CREATE TABLE "CompetitionEvent" (
 "opportunityId" TEXT NOT NULL REFERENCES "Opportunity"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 version INTEGER NOT NULL CHECK(version>0), "actorId" TEXT NOT NULL, action TEXT NOT NULL,
 snapshot JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("opportunityId", version)
);
CREATE FUNCTION bw_preserve_competition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND NOT EXISTS (SELECT FROM "Opportunity" WHERE id=OLD."opportunityId") THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'Competition history is immutable';
END $$;
CREATE TRIGGER competition_history BEFORE UPDATE OR DELETE ON "CompetitionEvent" FOR EACH ROW EXECUTE FUNCTION bw_preserve_competition();
CREATE TABLE "CompetitionMember" (
 "opportunityId" TEXT NOT NULL REFERENCES "Opportunity"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "accountId" TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('MANAGER','COORDINATOR','SPONSOR','REVIEWER','JUDGE','LEAD_JUDGE','APPROVER','FULFILLMENT','INVITEE')),
 PRIMARY KEY ("opportunityId","accountId")
);
CREATE INDEX "CompetitionMember_accountId_role_idx" ON "CompetitionMember"("accountId",role);
CREATE TABLE "CompetitionBuffer" (
 "organizationId" TEXT NOT NULL, "authorId" TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 payload JSONB, "updatedAt" TIMESTAMP(3) NOT NULL, PRIMARY KEY ("organizationId","authorId")
);
ALTER TABLE "Opportunity" ADD COLUMN "competitionCutoff" TIMESTAMP(3);
CREATE INDEX competition_registration ON "Opportunity" ("competitionCutoff") WHERE type='CHALLENGE' AND status='PUBLISHED';
ALTER TABLE "Opportunity" ADD COLUMN "competitionRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OpportunityApplication" ADD COLUMN "consentRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CompetitionMember" ADD CONSTRAINT competition_account_fk FOREIGN KEY ("accountId") REFERENCES "Account"(id) ON DELETE CASCADE;
ALTER TABLE "CompetitionBuffer" ADD CONSTRAINT competition_author_fk FOREIGN KEY ("authorId") REFERENCES "Account"(id) ON DELETE CASCADE;
ALTER TABLE "CompetitionBuffer" ADD CONSTRAINT competition_org_fk FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON DELETE CASCADE;
-- Preserve active staff authors as revocable managers on pre-existing challenges.
INSERT INTO "CompetitionMember" ("opportunityId","accountId",role)
 SELECT o.id,o."authorId",'MANAGER' FROM "Opportunity" o
 JOIN "OrganizationMembership" m ON m."organizationId"=o."organizationId" AND m."accountId"=o."authorId"
 WHERE o.type='CHALLENGE' AND m.enabled AND m.role='STAFF' AND 'organization.opportunities.manage'=ANY(m.permissions)
 ON CONFLICT DO NOTHING;
