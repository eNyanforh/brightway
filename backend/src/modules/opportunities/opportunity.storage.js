import { createR2Storage } from "../photos/photo.storage.js";

export function createApplicationStorage({ config = process.env, client } = {}) {
  const bucket = config.R2_APPLICATION_BUCKET?.trim();
  const storage = createR2Storage({ config: { ...config, R2_BUCKET: bucket }, client });
  function check() {
    if (!bucket || [config.R2_BUCKET, config.R2_IDENTITY_BUCKET, config.R2_MESSAGE_BUCKET, config.R2_POST_BUCKET]
      .some(other => other?.trim() === bucket))
      throw Object.assign(Error("Application files are temporarily unavailable. Try again later."), { status: 503 });
    try { storage.check(); }
    catch { throw Object.assign(Error("Application files are temporarily unavailable. Try again later."), { status: 503 }); }
  }
  return { check, put(...args) { check(); return storage.put(...args); },
    get(...args) { check(); return storage.get(...args); }, delete(...args) { check(); return storage.delete(...args); } };
}
