import { mediaTypes, extensionFor } from "./degree-media.js";
import { Router, raw } from "express";
import { rateLimit } from "express-rate-limit";
import { createRequireAuth, createSessionCookieConfig, requireTrustedOrigin } from "../auth/session.http.js";
import { campusError } from "./campus.schema.js";

export function createCampusRoutes({ campus, sessions, clientUrl, nodeEnv, isEnabledFor = () => false, lifecycleOnly = false }) {
  const router = Router(), path = "/organization-workspace/:organizationId/campus";
  router.use(path, (req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    if (nodeEnv === "production" || !isEnabledFor(req.params.organizationId)) {
      return res.status(404).json({ success: false, message: "Virtual Campus is unavailable." });
    }
    next();
  });
  const auth = createRequireAuth({ sessions, cookieName: createSessionCookieConfig(nodeEnv).name });
  const noStore = (req, res, next) => { res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }); next(); };
  const limiter = rateLimit({ windowMs: 60000, limit: 35, standardHeaders: "draft-8", legacyHeaders: false,
    keyGenerator: req => req.auth.account.id, message: { success: false, message: "Campus request limit reached. Retry shortly." } });
  const read = [noStore, auth];
  const write = [noStore, auth, requireTrustedOrigin(clientUrl), limiter];
  const actor = req => ({ accountId: req.auth.account.id, sessionId: req.auth.sessionId });
  const handle = (fn, status = 200) => async (req, res, next) => {
    try { res.status(status).json({ success: true, data: await fn(req, actor(req)) }); }
    catch (error) { next(error.status ? error : campusError(503, "Virtual Campus is temporarily unavailable.")); }
  };
  router.get(path + "/workspace/:section", read, handle((r, a) => campus.workspace(a, r.params.organizationId, r.params.section)));
  router.get(path + "/permission-members", read, handle((r, a) => campus.permissionMembers(a, r.params.organizationId, r.query)));
  router.get(path, read, handle((r, a) => campus.availability(a, r.params.organizationId)));
  router.put(path + "/setup", write, handle((r, a) => campus.setup(a, r.params.organizationId, r.body)));
  router.post(path + "/activate", write, handle((r, a) => campus.activate(a, r.params.organizationId, r.body)));
  router.post(path + "/pause", write, handle((r, a) => campus.pause(a, r.params.organizationId, r.body)));
  router.post(path + "/resume", write, handle((r, a) => campus.resume(a, r.params.organizationId, r.body)));
  router.patch(path + "/settings", write, handle((r, a) => campus.settings(a, r.params.organizationId, r.body)));
  router.post(path + "/engines", write, handle((r, a) => campus.enableEngine(a, r.params.organizationId, r.body)));
  router.patch(path + "/engines/:engine/configuration", write, handle((r, a) => campus.configureEngine(a, r.params.organizationId, r.params.engine, r.body)));
  router.get(path + "/permissions", read, handle((r, a) => campus.permissionGrants(a, r.params.organizationId)));
  router.put(path + "/permissions/:membershipId", write, handle((r, a) => campus.setPermission(a, r.params.organizationId, r.params.membershipId, r.body)));
  router.get(path + "/history", read, handle((r, a) => campus.history(a, r.params.organizationId, r.query)));
  router.get(path + "/onboarding", read, handle((r, a) => campus.onboarding(a, r.params.organizationId)));
  router.put(path + "/onboarding", write, handle((r, a) => campus.saveOnboarding(a, r.params.organizationId, r.body)));
  router.post(path + "/onboarding/complete", write, handle((r, a) => campus.completeOnboarding(a, r.params.organizationId, r.body)));
  // Academic, learner, announcement and billing APIs are not part of Stage 1.
  if (lifecycleOnly) return router;
  const finance = path + "/institutional-finance";
  router.get(finance, read, limiter, handle((r, a) => campus.financeOverview(a, r.params.organizationId, r.query)));
  router.post(finance, write, handle((r, a) => campus.financeChange(a, r.params.organizationId, r.body)));
  router.get(finance + "/access", read, limiter, handle((r, a) => campus.financeAccess(a, r.params.organizationId, r.query)));
  router.get(finance + "/statement", read, limiter, handle((r, a) => campus.personalFinance(a, r.params.organizationId, r.query)));
  router.post(finance + "/consent", write, handle((r, a) => campus.financeConsent(a, r.params.organizationId, r.body)));
  const degree = path + "/degree";
  router.get(degree, [...read, limiter], handle((r, a) => campus.degreeDashboard(a, r.params.organizationId, r.query)));
  router.get(degree + "/rooms/:section", [...read, limiter], handle((r, a) => campus.degreeRoom(a, r.params.organizationId, r.params.section)));
  router.post(degree + "/:kind", write, handle((r, a) => campus.degreeChange(a, r.params.organizationId, r.params.kind, r.body)));
  const files = degree + "/rooms/:section/lessons/:lesson/files";
  router.post(files, write, raw({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp", ...mediaTypes], limit: "5mb", inflate: false }),
    handle((r, a) => campus.uploadMaterial(a, r.params, r.body, r.get("Content-Type")), 201));
  router.delete(files + "/:resource", write, handle((r, a) => campus.removeMaterial(a, r.params)));
  router.get(files + "/:resource", read, limiter, async (req, res, next) => {
    try {
      const { bytes, type } = await campus.readMaterial(actor(req), req.params);
      const extension = extensionFor(type);
      res.set({ "Content-Type": type, "Content-Disposition": 'attachment; filename="lesson.' + extension + '"',
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" }).send(bytes);
    } catch (error) { next(error.status ? error : campusError(503, "Resource unavailable.")); }
  });
  const invites = path + "/student-invitations";
  router.post(invites, write, handle((r, a) => campus.inviteStudent(a, r.params.organizationId, r.body), 201));
  router.get(invites, read, handle((r, a) => campus.studentInvitations(a, r.params.organizationId, r.query)));
  router.get(invites + "/mine", read, handle((r, a) => campus.personalInvitations(a, r.params.organizationId)));
  router.post(invites + "/:id/respond", write, handle((r, a) => campus.decideInvitation(a, r.params.organizationId, r.params.id, r.body)));
  router.post(invites + "/:id/revoke", write, handle((r, a) => campus.decideInvitation(a, r.params.organizationId, r.params.id, {}, true)));
  router.get(path + "/announcements", read, handle((r, a) => campus.announcements(a, r.params.organizationId, r.query)));
  router.post(path + "/announcements", write, handle((r, a) => campus.publish(a, r.params.organizationId, r.body), 201));
  router.post(path + "/announcements/:announcementId/withdraw", write, handle((r, a) => campus.withdraw(a, r.params.organizationId, r.params.announcementId, r.body)));
  return router;
}
