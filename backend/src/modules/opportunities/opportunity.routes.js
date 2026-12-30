import { Router, raw } from "express";
import { rateLimit } from "express-rate-limit";
import { createRequireAuth, createSessionCookieConfig, requireTrustedOrigin } from "../auth/session.http.js";
import { fail } from "../network/network.schema.js";

export function createOpportunityRoutes({ opportunities, sessions, clientUrl, nodeEnv }) {
  const router = Router();
  const access = [(req, res, next) => { res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }); next(); },
    createRequireAuth({ sessions, cookieName: createSessionCookieConfig(nodeEnv).name })];
  const limit = rateLimit({ windowMs: 60000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false,
    keyGenerator: req => req.auth.account.id, message: { success: false, message: "Too many opportunity requests. Try again shortly." } });
  const write = [...access, requireTrustedOrigin(clientUrl), limit];
  const reads = rateLimit({ windowMs: 60000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false,
    keyGenerator: req => req.auth.account.id, message: { success: false, message: "Too many opportunity reads. Try again shortly." } });
  const read = [...access, reads];
  const actor = req => ({ accountId: req.auth.account.id, sessionId: req.auth.sessionId });
  const respond = (work, status = 200) => async (req, res, next) => {
    try { res.status(status).json({ success: true, data: await work(req, actor(req)) }); }
    catch (error) { next(error.status ? error : fail(503, "Opportunities are temporarily unavailable. Try again shortly.")); }
  };
  router.get("/challenge-entries",read,respond((r,a)=>opportunities.myEntries(a)));
  for (const prefix of ["","/organization-workspace/:organizationId"]) {
    const entries=prefix+"/opportunities/:id/entries";
    router.get(entries,read,respond((r,a)=>opportunities.participation(a,r.params.id,r.params.organizationId,r.query)));
    router.post(entries,write,respond((r,a)=>opportunities.changeEntry(a,r.params.id,r.params.organizationId,r.body)));
    router.get(entries+"/files/:fileId",read,async(req,res,next)=>{
      try {
        const {bytes,contentType}=await opportunities.readEntryFile(actor(req),req.params.id,req.params.organizationId,req.params.fileId);
        res.set({"Content-Type":contentType,"Content-Disposition":'attachment; filename="challenge.'+(contentType==="application/pdf"?"pdf":"webp")+'"',"X-Content-Type-Options":"nosniff"}).send(bytes);
      } catch(error){next(error.status?error:fail(503,"Attachment unavailable."));}
    });
  }
  router.post("/opportunities/:id/entries/files",write,raw({type:["application/pdf","image/jpeg","image/png","image/webp"],limit:"5mb"}),
    respond((r,a)=>opportunities.uploadEntry(a,r.params.id,r.query,r.body,r.get("Content-Type")),201));
  const challengeImage = async (req, res, next) => {
    try {
      const { bytes, contentType } = await opportunities.readChallengeAsset(actor(req), req.params.assetId);
      res.set({ "Content-Type": contentType, "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" })
        .send(bytes);
    } catch (error) { next(error.status ? error : fail(503, "Challenge image is temporarily unavailable.")); }
  };
  const download = organization => async (req, res, next) => {
    try {
      const file = await opportunities.readFile(actor(req), req.params.applicationId, req.params.fileId, organization ? req.params.organizationId : undefined);
      res.set({ "Content-Type": file.contentType, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'",
        "Content-Disposition": `attachment; filename="application-document.${file.contentType === "application/pdf" ? "pdf" : "webp"}"` }).send(file.bytes);
    } catch (error) { next(error.status ? error : fail(503, "This application file is temporarily unavailable.")); }
  };
  router.get("/opportunities", read, respond((r, a) => opportunities.browse(a, r.query)));
  router.get("/opportunities/:id", read, respond((r, a) => opportunities.detail(a, r.params.id)));
  router.get("/opportunities/challenge-assets/:assetId", read, challengeImage);
  router.put("/opportunities/:id/save", write, respond((r, a) => opportunities.saveOpportunity(a, r.params.id, r.body)));
  router.put("/opportunities/:id/application", write, respond((r, a) => opportunities.saveApplication(a, r.params.id, r.body)));
  router.get("/applications/me", read, respond((r, a) => opportunities.myApplications(a, r.query)));
  router.get("/applications/me/:applicationId", read, respond((r, a) => opportunities.application(a, r.params.applicationId)));
  router.post("/applications/me/:applicationId/competition-consent",write,respond((r,a)=>opportunities.consentCompetition(a,r.params.applicationId,r.body)));
  router.post("/applications/me/:applicationId/interview-confirmation", write,
    respond((r, a) => opportunities.confirmScholarshipInterview(a, r.params.applicationId, r.body)));
  router.post("/applications/me/:applicationId/offer", write, respond((r, a) => opportunities.respondToOffer(a, r.params.applicationId, r.body)));
  router.post("/applications/me/:applicationId/withdraw", write, respond((r, a) => opportunities.withdraw(a, r.params.applicationId, r.body)));
  router.post("/applications/me/:applicationId/files", write,
    raw({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], limit: "5mb" }),
    respond((r, a) => opportunities.upload(a, r.params.applicationId, r.query, r.body, r.get("Content-Type"))));
  router.get("/applications/me/:applicationId/files/:fileId", read, download(false));
  const path = "/organization-workspace/:organizationId";
  router.get(path+"/competition-buffer",read,respond((r,a)=>opportunities.competitionBuffer(a,r.params.organizationId)));
  router.put(path+"/competition-buffer",write,respond((r,a)=>opportunities.competitionBuffer(a,r.params.organizationId,r.body)));
  router.get(path+"/competitions/:id",read,respond((r,a)=>opportunities.competition(a,r.params.organizationId,r.params.id,undefined,r.query.before)));
  router.post(path+"/competitions/:id",write,respond((r,a)=>opportunities.competition(a,r.params.organizationId,r.params.id,r.body)));
  if (nodeEnv === "test" && opportunities.hiringAction) {
    router.get(path+"/hiring",read,respond((r,a)=>opportunities.hiringList(a,r.params.organizationId,null,r.query)));
    router.get("/applications/me/:id/hiring",read,respond((r,a)=>opportunities.hiringList(a,null,r.params.id)));
    for(const prefix of [path,""]){
      router.post(prefix+"/applications/me/:id/hiring",write,respond((r,a)=>opportunities.hiringAction(a,r.params.organizationId,r.params.id,r.body)));
      router.get(prefix+"/applications/me/:id/calendar/:round",read,async(req,res,next)=>{
        try{
          const data=await opportunities.hiringCalendar(actor(req),req.params.organizationId,req.params.id,req.params.round);
          res.set({"Content-Type":"text/calendar; charset=utf-8","Content-Disposition":"attachment; filename=interview.ics"}).send(data);
        }catch(e){next(e.status?e:fail(503,"Calendar unavailable."));}
      });
      router.get(prefix+"/applications/me/:id/hiring/:doc",read,async(req,res,next)=>{
        try{
          const pdf=await opportunities.hiringFile(actor(req),req.params.organizationId,req.params.id,req.params.doc);
          res.set({"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=employment-offer.pdf","X-Content-Type-Options":"nosniff"}).send(pdf);
        }catch(e){next(e.status?e:fail(503,"Offer unavailable."));}
      });
    }
  }
  router.get(path + "/opportunities", read, respond((r, a) => opportunities.list(a, r.params.organizationId, r.query)));
  router.get("/job-application-profile", read, respond((r,a) => opportunities.applicationProfile(a)));
  router.get("/job-searches", read, respond((r,a) => opportunities.listSearches(a)));
  router.post("/job-searches", write, respond((r,a) => opportunities.saveSearch(a,r.body)));
  router.put("/job-searches/:searchId", write, respond((r,a) => opportunities.changeSearch(a,r.params.searchId,r.body)));
  router.get(path + "/job-editor-draft", read, respond((r,a) => opportunities.jobDraft(a,r.params.organizationId)));
  router.put(path + "/job-editor-draft", write, respond((r,a) => opportunities.jobDraft(a,r.params.organizationId,r.body)));
  router.get(path + "/scholarship-editor-draft", read, respond((r, a) => opportunities.getScholarshipDraft(a, r.params.organizationId)));
  router.put(path + "/scholarship-editor-draft", write, respond((r, a) => opportunities.saveScholarshipDraft(a, r.params.organizationId, r.body)));
  router.delete(path + "/scholarship-editor-draft", write, respond((r, a) => opportunities.deleteScholarshipDraft(a, r.params.organizationId)));
  router.get(path + "/challenge-collaborator-search", read,
    respond((r, a) => opportunities.searchCollaborators(a, r.params.organizationId, r.query)));
  router.get(path + "/challenge-collaborations", read,
    respond((r, a) => opportunities.collaborationInvitations(a, r.params.organizationId)));
  router.put(path + "/challenge-collaborations/:opportunityId", write,
    respond((r, a) => opportunities.respondCollaboration(a, r.params.organizationId, r.params.opportunityId, r.body)));
  router.post(path + "/opportunities", write, respond((r, a) => opportunities.create(a, r.params.organizationId, r.body), 201));
  router.post(path + "/challenge-assets", write,
    raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: "5mb" }),
    respond((r, a) => opportunities.uploadChallengeAsset(a, r.params.organizationId, r.query, r.body, r.get("Content-Type")), 201));
  router.patch(path + "/opportunities/:id", write, respond((r, a) => opportunities.edit(a, r.params.organizationId, r.params.id, r.body)));
  router.put(path + "/opportunities/:id/status", write, respond((r, a) => opportunities.setStatus(a, r.params.organizationId, r.params.id, r.body)));
  if (nodeEnv === "test" && opportunities.hiringAction) {
    router.get(path + "/recruitment", read, respond((r, a) => opportunities.vacancies(a, r.params.organizationId, r.query)));
    router.get(path + "/recruitment/:id", read, respond((r, a) => opportunities.recruitmentBoard(a, r.params.organizationId, r.params.id)));
    router.put(path + "/recruitment/:id", write, respond((r, a) => opportunities.saveJobTeam(a, r.params.organizationId, r.params.id, r.body)));
    router.post(path + "/applications/:applicationId/recruitment", write, respond((r, a) => opportunities.jobAction(a, r.params.organizationId, r.params.applicationId, r.body)));
  }
  router.get(path + "/applications", read, respond((r, a) => opportunities.reviewList(a, r.params.organizationId, r.query)));
  router.get(path + "/scholarships", read, respond((r, a) => opportunities.scholarshipDashboard(a, r.params.organizationId, r.query)));
  router.get(path + "/scholarships/:opportunityId/selection", read, respond((r, a) => opportunities.scholarshipRanking(a, r.params.organizationId, r.params.opportunityId, r.query)));
  router.put(path + "/applications/:applicationId/reviewers", write, respond((r, a) => opportunities.assignScholarshipReviewers(a, r.params.organizationId, r.params.applicationId, r.body)));
  router.put(path + "/applications/:applicationId/assessment", write, respond((r, a) => opportunities.assessScholarship(a, r.params.organizationId, r.params.applicationId, r.body)));
  router.get(path + "/job-conversations", read, respond((r,a) => opportunities.jobInbox(a,r.query,r.params.organizationId)));
  router.get("/job-conversations", read, respond((r,a) => opportunities.jobInbox(a,r.query)));
  router.post(path + "/applications/:applicationId/contact", write, respond((r,a) =>
    opportunities.communicate(a, r.params.applicationId, r.body, r.params.organizationId)));
  router.post("/applications/me/:applicationId/contact", write, respond((r,a) =>
    opportunities.communicate(a, r.params.applicationId, r.body)));
  router.get(path + "/applications/:applicationId", read, respond((r, a) => opportunities.reviewDetail(a, r.params.organizationId, r.params.applicationId)));
  router.post(path + "/applications/:applicationId/award", write, respond((r, a) => opportunities.manageAward(a, r.params.organizationId, r.params.applicationId, r.body)));
  router.put(path + "/applications/:applicationId/status", write, respond((r, a) => opportunities.decide(a, r.params.organizationId, r.params.applicationId, r.body)));
  router.get(path + "/applications/:applicationId/files/:fileId", read, download(true));
  return router;
}
