-- Run as the actual application login on an isolated, migrated staging database.
-- No writes. A role that owns a table or inherits destructive access fails closed.
DO $$
DECLARE
  t text;
  rel regclass;
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = current_user AND
    (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
    OR has_schema_privilege(current_user, 'public', 'CREATE') THEN
    RAISE EXCEPTION 'Privileged runtime role';
  END IF;
  FOREACH t IN ARRAY ARRAY['ManagementAdministratorAudit','CredentialAuditEvent',
    'ReviewerRoleAudit','PasswordRecoveryAudit','MfaAudit','ManualIdentityAudit',
    'ProfilePhotoReviewAudit','IdentityNameChangeAudit','OrganizationOperatorAudit',
    'OrganizationRequestAudit','OrganizationStaffAudit','ManagementStaffAudit','ManagementAction',
    'VirtualCampusAudit','BillingAudit','InstitutionalEntry']
  LOOP
    rel := format('public.%I', t)::regclass;
    -- A privilege check alone cannot prove the migration installed the right
    -- row guard. Verify the active BEFORE UPDATE trigger for each history table.
    IF NOT EXISTS (
      SELECT FROM pg_trigger g
      JOIN pg_proc f ON f.oid = g.tgfoid
      WHERE g.tgrelid = rel AND NOT g.tgisinternal AND g.tgenabled IN ('O', 'A')
        AND (g.tgtype & 19) = 19 AND g.tgqual IS NULL AND g.tgattr = ''::int2vector
        AND f.pronamespace = 'public'::regnamespace
        AND f.proname = CASE t
          WHEN 'VirtualCampusAudit' THEN 'campus_audit_immutable'
          WHEN 'BillingAudit' THEN 'billing_immutable'
          WHEN 'InstitutionalEntry' THEN 'institutional_history_guard'
          ELSE 'protect_audit_update' END
    ) THEN
      RAISE EXCEPTION 'Missing immutable history trigger for %', t;
    END IF;
    IF NOT has_table_privilege(current_user, rel, 'SELECT')
      OR NOT has_table_privilege(current_user, rel, 'INSERT')
      OR has_table_privilege(current_user, rel, 'DELETE,TRUNCATE,TRIGGER')
      OR EXISTS (SELECT FROM pg_class WHERE oid = rel AND pg_has_role(current_user, relowner, 'MEMBER'))
      OR EXISTS (SELECT FROM pg_attribute WHERE attrelid = rel AND attnum > 0 AND NOT attisdropped
        AND has_column_privilege(current_user, rel, attnum, 'UPDATE')
        AND NOT (t = 'ManualIdentityAudit' AND attname = 'note')) THEN
      RAISE EXCEPTION 'Unexpected runtime privileges for %', t;
    END IF;
    IF t = 'ManualIdentityAudit' AND NOT has_column_privilege(current_user, rel, 'note', 'UPDATE') THEN
      RAISE EXCEPTION 'Identity retention cleanup permission missing';
    END IF;
  END LOOP;
END;
$$;
