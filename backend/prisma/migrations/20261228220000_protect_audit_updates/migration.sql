-- Existing billing and Campus triggers remain in force. The restricted runtime
-- role also has no DELETE or TRUNCATE rights (deploy/staging/check-audit-role.sql).
CREATE FUNCTION protect_audit_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'ManualIdentityAudit' THEN
    -- Only the feedback column can be cleared, and only after evidence purge.
    IF NEW.note IS NULL AND (to_jsonb(NEW) - 'note') = (to_jsonb(OLD) - 'note')
      AND EXISTS (SELECT 1 FROM public."ManualIdentityAttempt" a
        WHERE a.id = OLD."attemptId" AND a."requestId" = OLD."requestId"
          AND a."purgedAt" IS NOT NULL AND a."purgedAt" >= a."purgeAt") THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Audit history is immutable';
END;
$$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ManagementAdministratorAudit','CredentialAuditEvent',
    'ReviewerRoleAudit','PasswordRecoveryAudit','MfaAudit','ManualIdentityAudit',
    'ProfilePhotoReviewAudit','IdentityNameChangeAudit','OrganizationOperatorAudit',
    'OrganizationRequestAudit','OrganizationStaffAudit','ManagementStaffAudit','ManagementAction']
  LOOP
    EXECUTE format('CREATE TRIGGER audit_update_guard BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION protect_audit_update()', t);
  END LOOP;
END;
$$;
