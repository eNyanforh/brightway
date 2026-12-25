ALTER TABLE "OpportunityApplication" ADD COLUMN "jobEligibility" JSONB, ADD COLUMN "jobTermsVersion" INTEGER;
CREATE TABLE "JobEditorDraft" (
 "organizationId" TEXT NOT NULL REFERENCES "Organization"(id) ON DELETE CASCADE,
 "authorId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE CASCADE,
 payload JSONB, version INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("organizationId","authorId"));
CREATE TABLE "JobSearch" (
 id TEXT PRIMARY KEY, "accountId" TEXT NOT NULL REFERENCES "Account"(id) ON DELETE CASCADE,
 name VARCHAR(80) NOT NULL, filters JSONB NOT NULL, alerts BOOLEAN NOT NULL DEFAULT FALSE,
 version INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("accountId",name));
CREATE INDEX job_search_alerts ON "JobSearch" ("accountId") WHERE alerts;
CREATE TABLE "JobPublication" (
 "opportunityId" TEXT NOT NULL REFERENCES "Opportunity"(id) ON DELETE CASCADE,
 version INTEGER NOT NULL, terms JSONB NOT NULL, "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("opportunityId",version));
CREATE INDEX published_job_deadline ON "Opportunity"(deadline,id) WHERE status='PUBLISHED' AND type='JOB';
CREATE INDEX published_job_date ON "Opportunity"("publishedAt",id) WHERE status='PUBLISHED' AND type='JOB';
INSERT INTO "JobPublication" ("opportunityId", version, terms, "publishedAt")
 SELECT id, version, to_jsonb(o)-ARRAY['inputHash','requestKey','authorId'], "publishedAt"
 FROM "Opportunity" o WHERE type='JOB' AND status='PUBLISHED' AND "publishedAt" IS NOT NULL;

-- Shared by the catalog and transactional in-app alerts. Missing values never match an explicit filter.
CREATE FUNCTION bw_job_matches(o "Opportunity", employer text, f jsonb, stamp timestamp)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT
 (NOT f ? 'q' OR strpos(lower(concat_ws(' ',o.title,o.description,o.location,employer,o.details->>'specialization',o.details->>'requiredSkills',o.details->>'preferredSkills')),lower(f->>'q'))>0)
 AND (NOT f ? 'organization' OR strpos(lower(employer),lower(f->>'organization'))>0)
 AND (NOT f ? 'specialization' OR strpos(lower(o.details->>'specialization'),lower(f->>'specialization'))>0)
 AND (NOT f ? 'category' OR lower(o.details->>'category')=lower(f->>'category') OR EXISTS (
   SELECT FROM jsonb_array_elements_text(o.details->'categories') c WHERE lower(c)=lower(f->>'category')))
 AND (NOT f ? 'employment' OR o."jobDetails"->>'type'=f->>'employment' OR (o.details->'jobTypes') ? (f->>'employment'))
 AND (NOT f ? 'experience' OR o.details->>'experienceLevel'=f->>'experience' OR (o.details->'experienceLevels') ? (f->>'experience'))
 AND (NOT f ? 'education' OR o.details->>'education'=f->>'education')
 AND (NOT f ? 'mode' OR o."workMode"=f->>'mode')
 AND (NOT f ?| ARRAY['country','region','city'] OR
   (o."workMode"='REMOTE' AND NOT f ?| ARRAY['region','city'] AND
     (o.details->>'locationScope'='WORLDWIDE' OR EXISTS (
       SELECT FROM jsonb_array_elements_text(o.details->'eligibleCountries') e WHERE lower(e)=lower(f->>'country'))))
   OR EXISTS (
   SELECT FROM jsonb_array_elements(jsonb_build_array(o.details) || coalesce(o.details->'moreLocations','[]')) p
   WHERE (NOT f ? 'country' OR lower(p->>'country')=lower(f->>'country'))
   AND (NOT f ? 'region' OR lower(p->>'region')=lower(f->>'region'))
   AND (NOT f ? 'city' OR lower(p->>'city')=lower(f->>'city'))))
 AND (NOT f ? 'currency' OR o."jobDetails"->>'salaryCurrency'=f->>'currency')
 AND (NOT f ? 'period' OR o."jobDetails"->>'salaryPeriod'=f->>'period')
 AND (NOT f ? 'minPay' OR (o."jobDetails"->>'salaryMax')::numeric >= (f->>'minPay')::numeric)
 AND (NOT f ? 'maxPay' OR (o."jobDetails"->>'salaryMin')::numeric <= (f->>'maxPay')::numeric)
 AND (NOT f ? 'postedDays' OR o."publishedAt" >= stamp - (f->>'postedDays')::integer * interval '1 day')
 AND (NOT f ? 'deadlineBy' OR o.deadline < (f->>'deadlineBy')::date + interval '1 day')
$$;
