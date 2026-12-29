// Personal discovery uses student status even before section registration.
// The degree service independently rechecks authority on each dashboard load.
export async function discoverDegrees(db, accountId, rollout) {
  if (!accountId || !rollout.enabled || !rollout.organizationIds.length) return [];
  const product = await db.productAvailability.findUnique({
    where: { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } },
    select: { enabled: true },
  });
  if (!product?.enabled) return [];
  // Organization and location verifiedAt are required DateTime columns.
  return db.degreeStudent.findMany({
    where: {
      accountId, status: "ACTIVE", campusId: { in: rollout.organizationIds },
      account: { status: "ACTIVE", emailVerifiedAt: { not: null } },
      configuration: { campus: {
        status: "ACTIVE", configurationStatus: "READY", enabledEngines: { has: "HIGHER_EDUCATION" },
        organization: {
          status: "ACTIVE", type: "SCHOOL", request: { status: "APPROVED" },
          locations: { some: { countryCode: "LR" } },
        },
      } },
    },
    select: { campusId: true }, orderBy: { campusId: "asc" }, take: 100,
  });
}
