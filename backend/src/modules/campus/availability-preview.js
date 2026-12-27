// Adapted from #187. Rollout never substitutes for service membership checks.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function campusPreviewIds(nodeEnv, config) {
  if (!["development", "test"].includes(nodeEnv) ||
      config.VIRTUAL_CAMPUS_PREVIEW_ENABLED !== "true") return new Set();
  const raw = config.VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS;
  if (typeof raw !== "string") return new Set();
  const ids = raw.split(",").map(id => id.trim());
  return new Set(ids.every(id => uuid.test(id)) ? ids : []);
}
