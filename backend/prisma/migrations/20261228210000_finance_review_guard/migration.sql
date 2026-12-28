CREATE UNIQUE INDEX "finance_review_retry" ON "VirtualCampusAudit"
  ("campusId", "actorId", (data->>'requestKey'))
  WHERE action IN ('FINANCE_REQUEST', 'FINANCE_DECISION', 'FINANCE_CLOSE');
CREATE UNIQUE INDEX "finance_review_once" ON "VirtualCampusAudit"
  ("campusId", (data->>'proposalId')) WHERE action = 'FINANCE_DECISION';
CREATE UNIQUE INDEX "finance_close_once" ON "VirtualCampusAudit"
  ("campusId", (data->>'engine'), (data->>'day')) WHERE action = 'FINANCE_CLOSE';
CREATE TRIGGER "finance_review_immutable" BEFORE UPDATE OR DELETE ON "VirtualCampusAudit"
  FOR EACH ROW WHEN (OLD.action IN ('FINANCE_REQUEST', 'FINANCE_DECISION', 'FINANCE_CLOSE'))
  EXECUTE FUNCTION institutional_history_guard();
