import { checkedAttachment, mediaTypes, scanAttachment } from "./degree-media.js";
import { randomUUID } from "node:crypto";
import { createR2Storage } from "../photos/photo.storage.js";
import { processEvidence, EVIDENCE_MAX_BYTES } from "../credentials/evidence.process.js";
import { campusError as fail, campusId } from "./campus.schema.js";

export function privateMaterials(config = process.env) {
  const bucket = config.R2_CAMPUS_BUCKET?.trim();
  const quota = Number(config.CAMPUS_QUOTA_BYTES || 104857600);
  if (!bucket || config.CAMPUS_PRIVATE_STORAGE !== "true" || !Number.isSafeInteger(quota) || quota < 1 ||
      Object.entries(config).some(([key, value]) => key !== "R2_CAMPUS_BUCKET" && /^R2_.*BUCKET$/.test(key) && value?.trim() === bucket)) return null;
  const media = config.CAMPUS_PRIVATE_MEDIA === "true";
  const scan = media || config.CAMPUS_SCAN_ATTACHMENTS === "true" ? scanAttachment : null;
  return { media, scan, ...createR2Storage({ config: { ...config, R2_BUCKET: bucket } }), quota };
}

export function materials(run, storage) {
  const audit = (ctx, action, id) => ctx.db.virtualCampusAudit.create({ data: {
    ...ctx.key, actorId: ctx.accountId, action, data: { resourceId: id },
  } });
  async function authorize(ctx, offeringId, lessonId, write) {
    const { instructor } = await ctx.room(campusId(offeringId));
    if (write && !instructor) throw fail(403, "Only the assigned lecturer may change files.");
    if (instructor) await ctx.get("lesson", campusId(lessonId), {module:{offeringId}});
    else await ctx.accessibleLesson(offeringId,campusId(lessonId));
    if (!storage) throw fail(503, "Private Campus storage is unavailable.");
  }
  async function find(ctx, route, write) {
    await authorize(ctx, route.section, route.lesson, write);
    return ctx.get("resource", campusId(route.resource), { lessonId: route.lesson, archived: false });
  }
  return {
    async uploadMaterial(actor, route, buffer, type) {
      const id = route.organizationId;
      const check = ctx => authorize(ctx, route.section, route.lesson, true);
      await run(actor, id, false, check);
      if (!["application/pdf","image/png","image/jpeg","image/webp",...mediaTypes].includes(type)) throw fail(415, "Use PDF, PNG, JPEG or WebP.");
      const { bytes, contentType } = await checkedAttachment(buffer,type,storage,processEvidence);
      if (bytes.length > EVIDENCE_MAX_BYTES) throw fail(413, "File is too large.");
      const objectKey = "campus/" + id + "/" + randomUUID();
      await storage.put(objectKey, bytes, contentType);
      try {
        return await run(actor, id, true, async ctx => {
          await check(ctx);
          const usage = await ctx.db.degreeResource.aggregate({ where: { ...ctx.key, archived: false }, _sum: { size: true } });
          if ((usage._sum.size || 0) + bytes.length > storage.quota) throw fail(409, "Campus storage quota exceeded.");
          const row = await ctx.db.degreeResource.create({ data: { ...ctx.key, lessonId: route.lesson, objectKey, contentType, size: bytes.length } });
          await audit(ctx, "MATERIAL_ADDED", row.id);
          return { id: row.id };
        });
      } catch (error) {
        await storage.delete(objectKey).catch(() => {});
        throw error;
      }
    },
    async readMaterial(actor, route) {
      const id = route.organizationId;
      const row = await run(actor, id, false, ctx => find(ctx, route, false));
      if (mediaTypes.includes(row.contentType) && (!storage.media || !storage.scan)) throw fail(503,"Private media unavailable.");
      const bytes = await storage.get(row.objectKey, { maxBytes: row.size });
      if (bytes.length !== row.size) throw fail(503, "Incomplete resource.");
      await run(actor, id, false, async ctx => {
        await find(ctx, route, false);
        await audit(ctx, "MATERIAL_READ", row.id);
      });
      return { bytes, type: row.contentType };
    },
    async removeMaterial(actor, route) {
      const row = await run(actor, route.organizationId, true, async ctx => {
        const file = await find(ctx, route, true);
        await ctx.db.degreeResource.update({ where: { id: file.id }, data: { archived: true } });
        await audit(ctx, "MATERIAL_REMOVED", file.id);
        return file;
      });
      await storage.delete(row.objectKey);
      return { id: row.id };
    },
  };
}
