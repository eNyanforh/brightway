ALTER TABLE "ScholarshipAward" ADD CONSTRAINT "ScholarshipAward_response_state_check" CHECK (
 ("status"='OFFERED' AND "respondedAt" IS NULL AND "closedAt" IS NULL) OR
 ("status"='ACCEPTED' AND "respondedAt" IS NOT NULL AND "closedAt" IS NULL) OR
 ("status"='DECLINED' AND "respondedAt" IS NOT NULL AND "closedAt" IS NOT NULL) OR
 ("status" IN ('EXPIRED','CANCELLED') AND "closedAt" IS NOT NULL) OR
 ("status"='COMPLETED' AND "respondedAt" IS NOT NULL AND "closedAt" IS NOT NULL)
);
CREATE UNIQUE INDEX "ScholarshipDisbursement_award_reference_ci" ON "ScholarshipDisbursement"("awardId", lower("reference"));

-- The service uses the opportunity/organization lock for workflow ordering.
-- The award row lock is an extra database-level defense against direct,
-- concurrent writes exceeding the published fixed monetary award.
CREATE FUNCTION "checkScholarshipFulfillment"() RETURNS trigger AS $$
DECLARE
  award "ScholarshipAward"%ROWTYPE;
  total numeric;
BEGIN
  SELECT * INTO award FROM "ScholarshipAward" WHERE id=NEW."awardId" FOR UPDATE;
  IF award.id IS NULL OR award.status <> 'ACCEPTED' THEN
    RAISE EXCEPTION 'Scholarship award must be accepted before fulfillment' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD."voidedAt" IS NOT NULL OR
       (NEW."id", NEW."awardId", NEW."kind", NEW."amount", NEW."currency", NEW."reference", NEW."description", NEW."fulfilledAt", NEW."createdAt")
       IS DISTINCT FROM
       (OLD."id", OLD."awardId", OLD."kind", OLD."amount", OLD."currency", OLD."reference", OLD."description", OLD."fulfilledAt", OLD."createdAt")
       OR NEW."voidedAt" IS NULL THEN
      RAISE EXCEPTION 'Scholarship fulfillment records may only be voided once' USING ERRCODE='23514';
    END IF;
  END IF;
  IF NEW."fulfilledAt" < award."respondedAt" THEN
    RAISE EXCEPTION 'Fulfillment cannot predate award acceptance' USING ERRCODE='23514';
  END IF;
  IF award.amount IS NULL THEN
    IF NEW.kind <> 'IN_KIND' THEN RAISE EXCEPTION 'No fixed cash award' USING ERRCODE='23514'; END IF;
  ELSE
    IF NEW.kind <> 'CASH' OR NEW.currency <> award.currency THEN
      RAISE EXCEPTION 'Fulfillment currency or kind differs from award' USING ERRCODE='23514';
    END IF;
    SELECT COALESCE(SUM(amount),0) INTO total FROM "ScholarshipDisbursement"
      WHERE "awardId"=NEW."awardId" AND "voidedAt" IS NULL AND id<>NEW.id;
    IF NEW."voidedAt" IS NULL AND total+NEW.amount>award.amount THEN
      RAISE EXCEPTION 'Scholarship fulfillment exceeds published award' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "ScholarshipDisbursement_fulfillment_check" BEFORE INSERT OR UPDATE ON "ScholarshipDisbursement"
FOR EACH ROW EXECUTE FUNCTION "checkScholarshipFulfillment"();
