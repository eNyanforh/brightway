-- Extend the existing paired target constraint only for reported listings.
-- The target ID survives moderation for the case and audit history.
ALTER TABLE "ManagementCase"
  DROP CONSTRAINT "ManagementCase_target_check",
  ADD CONSTRAINT "ManagementCase_target_check" CHECK (
    ("targetType" IS NULL AND "targetId" IS NULL)
    OR ("targetType" IS NOT NULL AND "targetId" IS NOT NULL AND (
      "targetType" IN ('ACCOUNT', 'ORGANIZATION')
      OR ("kind" = 'REPORT' AND "targetType" = 'OPPORTUNITY')
    ))
  );
