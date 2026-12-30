import { ContactFields, JobContact } from "../components/opportunities/JobContact";
import { blankContact, contactFields } from "../components/opportunities/job-contact-fields";
import { Participation } from "../components/opportunities/Participation";
import {Terms} from "../components/opportunities/Competition";
import Hiring from "../components/opportunities/Hiring";
import { jobLabels } from "../../../shared/job-pipeline.mjs";
import { awardLabels } from "../components/opportunities/award-labels";
import ScholarshipAward from "../components/opportunities/ScholarshipAward";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { opportunitiesApi as api } from "../api/opportunities";
import { useAuth } from "../auth/useAuth";
import { JOB_TYPES, JOB_COMPENSATION_TYPES, formatJobSalary, OPPORTUNITY_TYPES, APPLICATION_STATUSES, OPPORTUNITY_STATUSES } from "../../../shared/opportunities.mjs";
import OpportunityOrganization from "../components/opportunities/OpportunityOrganization";
import JobEligibility, { JobBookmark } from "../components/opportunities/JobEligibility";
import { jobCriteria,jobIssue } from "../../../shared/job-eligibility.mjs";
import ApplicationQuestions from "../components/opportunities/ApplicationQuestions";
import ScholarshipEligibility from "../components/opportunities/ScholarshipEligibility";
import { scholarshipOpeningInstant } from "../../../shared/opportunity-timezone.mjs";
import { scholarshipCriteria, screeningIssues } from "../../../shared/scholarship-selection.mjs";
import ApplicationHistory from "../components/opportunities/ApplicationHistory";
import OpportunityExtendedDetails from "../components/opportunities/OpportunityExtendedDetails";
import { CHALLENGE_PRIZE_TYPES, challengePrizeValue } from "../../../shared/challenges.mjs";
import { challengeDeadlineReminder } from "../components/opportunities/challenge-deadline";
import ChallengeCoHosts from "../components/opportunities/ChallengeCoHosts";
import ChallengeApplicationPosts from "../components/opportunities/ChallengeApplicationPosts";
import "../components/opportunities/opportunity-editor-wizard.css";
import "../components/opportunities/opportunities.css";
// Enabled only by the isolated deferred-workflow browser fixture.
const advancedJobs = import.meta.env.DEV && import.meta.env.MODE === "post-mvp-regression";
export default function OpportunityDetailPage({ application = false }) {
  const { id } = useParams(), { account } = useAuth();
  return <Detail key={`${account.id}:${id}:${application}`} id={id} applicationRoute={application} />;
}
function Detail({ id, applicationRoute }) {
  const [opportunity, setOpportunity] = useState(null), [app, setApp] = useState(null), [answers, setAnswers] = useState({});
  const [contact,setContact] = useState(blankContact);
  const [declarations, setDeclarations] = useState({});
  const [error, setError] = useState(null), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [consent, setConsent] = useState(false), [publicParticipant, setPublicParticipant] = useState(false), [withdrawOpen, setWithdrawOpen] = useState(false);
  const current = useRef(null), lock = useRef(false);
  const load = useCallback(async () => {
    current.current?.abort(); const controller = new AbortController(); current.current = controller;
    try {
      let row, application;
      if (applicationRoute) { application = await api.application(id, controller.signal); row = application.opportunity; }
      else { const result = await api.detail(id, controller.signal); row = result.opportunity; application = result.application ? await api.application(result.application.id, controller.signal) : null; }
      if (!controller.signal.aborted) { setOpportunity(row); setApp(application); setContact(contactFields(application?.jobContact)); setAnswers(application?.answers || {}); setConsent(false); setDeclarations(application?.scholarshipDeclarations || (application?.status !== "DRAFT" || application.jobTermsVersion === row.version ? application?.jobEligibility?.declarations : null) || {}); setError(null); setDirty(false); }
    } catch (e) { if (!controller.signal.aborted) setError(e); }
  }, [id, applicationRoute]);
  useEffect(() => { let active = true; queueMicrotask(() => { if (active) void load(); }); return () => { active = false; current.current?.abort(); }; }, [load]);
  useEffect(() => { if (!dirty) return; const guard = e => { e.preventDefault(); e.returnValue = ""; }; window.addEventListener("beforeunload", guard); return () => window.removeEventListener("beforeunload", guard); }, [dirty]);
  async function action(work, success) {
    if (lock.current) return; lock.current = true; setBusy(true); setNotice(""); setError(null);
    const controller = new AbortController(); current.current = controller;
    try { const result = await work(controller.signal); if (!controller.signal.aborted) { setApp(result); setAnswers(result.answers); setDeclarations(result.scholarshipDeclarations || result.jobEligibility?.declarations || {}); setDirty(false); setWithdrawOpen(false); setNotice(success || (result.status === "SUBMITTED" ? "Your application has been submitted. Track updates here or in My applications." : result.status === "WITHDRAWN" ? "Your application has been withdrawn." : result.awardStage ? "Offer response recorded." : "Draft saved.")); } }
    catch (e) { if (!controller.signal.aborted) { setError(e); if ([401, 403, 404].includes(e.status)) setNotice(""); } }
    finally { if (!controller.signal.aborted) { lock.current = false; setBusy(false); } }
  }
  const [accepted,accept]=useState("");
  const termsKey=opportunity?.id+"-"+opportunity?.version;
  const payload = (action, version = app?.version || 0) => ({ action, shareProfile: consent,
    ...(opportunity.type === "JOB" && !advancedJobs ? { jobContact: contact, contactConsent: action === "SUBMIT" && consent } : {}),
    ...(opportunity.type === "CHALLENGE" ? { publicParticipant,...(accepted===termsKey?{competitionConsent:opportunity.version}:{}) } : {}),
    ...(opportunity.type === "JOB" && opportunity.details?.eligibilityVersion ? { jobDeclarations: declarations } : {}),
    ...(opportunity.type === "SCHOLARSHIP" ? { scholarshipDeclarations: declarations } : {}),
    expectedVersion: version, expectedOpportunityVersion: opportunity.version, answers: Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== undefined)) });
  async function upload(questionId, file) {
    if (file.size > 5 * 1024 * 1024) { setError(new Error("Choose a file up to 5 MiB.")); return; }
    if (opportunity.type === "JOB") setConsent(false);
    await action(async signal => {
      const saved = await api.save(opportunity.id, payload("SAVE"), signal);
      // Persist the new version even if the file transfer fails, so retry uses
      // the committed draft rather than an obsolete version.
      if (!signal.aborted) { setApp(saved); setDirty(false); }
      return api.upload(saved.id, { expectedVersion: saved.version, questionId }, file, signal);
    });
  }
  const opensAt = opportunity?.type === "SCHOLARSHIP" && opportunity?.details?.openingDate ?
    scholarshipOpeningInstant(opportunity.details) : null;
  const open = opportunity?.status === "PUBLISHED" && new Date(opportunity.deadline) > new Date() &&
    (!opensAt || opensAt <= new Date());
  const editable = open && !opportunity?.registrationIssue && (!app || app.status === "DRAFT");
  const blocked = busy || [401, 404, 409].includes(error?.status);
  const questions = app?.opportunitySnapshot?.questions || opportunity?.questions || [];
  const postRequirements = app?.opportunitySnapshot?.postRequirements || opportunity?.postRequirements || [];
  const scholarship = opportunity?.type === "SCHOLARSHIP";
  const eligibilityDetails = app?.opportunitySnapshot?.details || opportunity?.details || {};
  const job = opportunity?.type === "JOB" && eligibilityDetails.eligibilityVersion === 1;
  const criteria = job ? jobCriteria(eligibilityDetails) : [];
  const issue = job && jobIssue(criteria,declarations,true);
  const eligibilityIncomplete = Boolean(issue) || scholarship && screeningIssues(scholarshipCriteria(eligibilityDetails), declarations).length > 0;
  const challenge = opportunity?.type === "CHALLENGE";
  const opportunityBackground = opportunity?.coverAssetId || (challenge ? opportunity?.backgroundAssetId || opportunity?.titleAssetId : null);
  const coverBackground = opportunityBackground ? api.challengeAssetUrl(opportunityBackground) : null;
  return <section className="bw-op-page bw-op-detail" aria-busy={busy}>
    <Link className="bw-op-back" to="/opportunities?view=applications">← My applications</Link>
    {error && <div className="bw-op-feedback" role="alert"><p>{error.message}</p>{error.status === 403 && <p><Link to="/profile">Complete your profile</Link> · <Link to="/security">Account security</Link></p>}<button type="button" disabled={busy} onClick={() => { if (!dirty || window.confirm("Reload and discard unsaved answers?")) void load(); }}>Reload saved application</button></div>}
    {notice && <p className="bw-op-success" role="status">{notice}</p>}
    {!opportunity && !error && <p role="status">Opening opportunity…</p>}
    {opportunity && <>
      {opportunity.status === "PUBLISHED" && <Link to="/help/reports" state={{ reportedOpportunity: { id: opportunity.id, title: opportunity.title } }}>Report this opportunity</Link>}
      <header className={`bw-op-detail-header bw-op-${opportunity.type.toLowerCase()}`}
        style={coverBackground ? {
          backgroundImage: `linear-gradient(90deg, rgba(10,20,37,.94), rgba(10,20,37,.60)), url("${coverBackground}")`,
          backgroundSize: "cover", backgroundPosition: challenge?"50% "+(opportunity.details?.competition?.position??50)+"%":"center",
        } : undefined}>
        <p className="bw-op-eyebrow">{OPPORTUNITY_TYPES[opportunity.type].label} · {OPPORTUNITY_STATUSES[opportunity.status]}</p>
         <h1>{app?.opportunitySnapshot?.title || opportunity.title}</h1>
        <OpportunityOrganization organization={opportunity.organization} inverse />
        {challenge && <ChallengeCoHosts collaborators={opportunity.collaborators} />}
        <div className="bw-op-detail-meta">
          {!challenge && <span>{opportunity.location}</span>}
          {!challenge && <span>{opportunity.workMode.replaceAll("_", " ")}</span>}
          {opportunity.type === "SCHOLARSHIP" && opportunity.details?.fundingType &&
            <span>{opportunity.details.fundingType.replaceAll("_", " ")}</span>}
          {opportunity.type === "JOB" && opportunity.jobDetails && <>
            {JOB_TYPES[opportunity.jobDetails.type] && <span>{JOB_TYPES[opportunity.jobDetails.type]}</span>}
            {JOB_COMPENSATION_TYPES[opportunity.jobDetails.compensationType] &&
              <span>{JOB_COMPENSATION_TYPES[opportunity.jobDetails.compensationType]}</span>}
            {formatJobSalary(opportunity.jobDetails) && <span>{formatJobSalary(opportunity.jobDetails)}</span>}
          </>}
          <span>Deadline: {new Date(opportunity.deadline).toLocaleString("en-GB")}</span>
          {challenge && <span>{challengeDeadlineReminder(opportunity.deadline)}</span>}
        </div>

      </header>
      {challenge && <section className="bw-op-surface bw-op-challenge-rewards">
        <h2>Prizes and rewards</h2>
        {Array.isArray(opportunity.prizes) && opportunity.prizes.length
          ? <ul>{opportunity.prizes.map((item, index) =>
            <li key={index}><strong>{CHALLENGE_PRIZE_TYPES[item.type] || "Prize"}</strong> — {challengePrizeValue(item)}</li>)}</ul>
          : <p>{opportunity.prize || "Prizes will be announced by the organizer."}</p>}
        <p>Applications and participation take place on BrightWay. No offline or external submissions.</p>
      </section>}
      {challenge && open && !applicationRoute && <JobBookmark job={opportunity} label="challenge"/>}
      {opportunity.type === "JOB" && open && !applicationRoute && <JobBookmark job={opportunity}/>}
      <div className="bw-op-detail-layout"><div>
        <section className="bw-op-surface"><h2>About this opportunity</h2><p className="bw-op-description">{app?.opportunitySnapshot?.description || opportunity.description}</p></section>
        {challenge&&<div className="competition">{[opportunity.titleAssetId,opportunity.backgroundAssetId].filter(id=>id&&id!==opportunityBackground).map(id=><img key={id} src={api.challengeAssetUrl(id)} alt="Organizer artwork" style={{maxWidth:"100%"}}/>)}{opportunity.sponsorLogoIds?.map((id,i)=><img key={id} src={api.challengeAssetUrl(id)} width="80" alt={"Challenge sponsor "+(i+1)}/>)}</div>}
        {challenge&&<Terms row={app?.opportunitySnapshot||opportunity}/>}
        {challenge&&app?.submittedAt&&opportunity.competitionRevision>app.opportunitySnapshot?.version&&<section className="bw-op-surface">
          <h3>Revised competition terms</h3><p>{opportunity.description}</p><Terms row={opportunity}/>
          {app.consentRevision===opportunity.competitionRevision?<p>Revised terms accepted.</p>:["PUBLISHED","CLOSED"].includes(opportunity.status)&&["SUBMITTED","UNDER_REVIEW","SHORTLISTED"].includes(app.status)&&
          <button className="bw-op-primary" disabled={blocked} onClick={()=>{if(window.confirm("Accept the revised competition terms?"))void action(signal=>api.acceptCompetition(app.id,{expectedVersion:app.version,revision:opportunity.competitionRevision},signal))}}>Accept revised terms</button>}
        </section>}
        <OpportunityExtendedDetails opportunity={app?.opportunitySnapshot ? { ...opportunity, ...app.opportunitySnapshot } : opportunity} />
        {challenge && opportunity.details?.competition?.participation ? <Participation key={opportunity.id} row={opportunity}/> : <section className="bw-op-surface"><div className="bw-op-section-title"><h2>{editable ? "Your application" : "Application details"}</h2>{app && <span className={`bw-op-status bw-op-status-${app.status.toLowerCase()}`}>{app.status === "CLOSED" ? "Closed" : jobLabels[app.jobStage] || awardLabels[app.awardStage] || APPLICATION_STATUSES[app.status]}</span>}</div>
          {open&&opportunity.registrationIssue&&<p role="status">{opportunity.registrationIssue}</p>}
          {editable&&opportunity.submissionPending&&<p role="status">Registration is open. Save your draft now and submit when the submission window opens.</p>}
          {!open && !app && <p>{opensAt && opensAt > new Date()
            ? "Applications open on " + opensAt.toLocaleDateString("en-GB") + "."
            : "This opportunity is no longer accepting applications."}</p>}
          {!editable && app?.feedback && <div className="bw-op-feedback"><h3>Update from the organization</h3><p>{app.feedback}</p></div>}
          {(editable || app) && <>
            {editable && <p>Save a draft at any time. Required questions are marked with an asterisk.</p>}
            {opportunity.type === "JOB" && !advancedJobs && (editable ?
              <ContactFields value={contact} disabled={blocked} change={v=>{setContact(v);setDirty(true);setConsent(false);}}/> :
              app?.submittedAt && app.status !== "WITHDRAWN" && <JobContact key={app.id} app={app}/>)}
            {job && <JobEligibility criteria={criteria} editable={editable} disabled={blocked} declarations={declarations} issue={issue}
              changed={app?.status === "DRAFT" && app.jobTermsVersion !== opportunity.version} questions={questions} answers={answers} files={app?.files}
              onChange={(key,value)=>{ setDeclarations(old=>{const next={...old}; if(value) next[key]=value; else delete next[key]; return next;}); setDirty(true); setConsent(false); }}/>}
            {scholarship && <ScholarshipEligibility details={eligibilityDetails} declarations={declarations} screening={app?.scholarshipScreening} readOnly={!editable} disabled={blocked} onChange={(key, value) => { setDeclarations(old => { const next = { ...old }; if (value) next[key] = value; else delete next[key]; return next; }); setDirty(true); }} />}
            <ChallengeApplicationPosts requirements={postRequirements} answers={answers} readOnly={!editable}
              disabled={blocked} onChange={(key, value) => { setAnswers(old => ({ ...old, [key]: value })); if (job) setConsent(false); setDirty(true); }} />
            <ApplicationQuestions questions={questions} answers={answers} files={app?.files} applicationId={app?.id} disabled={blocked} readOnly={!editable} onChange={(key, value) => { setAnswers(old => ({ ...old, [key]: value })); if (job) setConsent(false); setDirty(true); }} onFile={upload} />
            {editable && <><div className="bw-op-consent">{challenge&&opportunity.details?.competition&&<label><input type="checkbox" checked={accepted===termsKey} disabled={blocked} onChange={e=>accept(e.target.checked?termsKey:"")}/><span>I have read and accept this competition’s current rules and declarations (version {opportunity.version}).</span></label>}<label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={blocked} /><span>Share my answers, attachments, and a snapshot of my name, headline, location, skills, interests, and verified credentials with authorized {opportunity.organization.name} staff. {opportunity.type === "JOB" && !advancedJobs ? "I also share the contact details entered here and allow BrightWay messages about this vacancy. Private account details are excluded." : "My private contact details are excluded."}</span></label>{opportunity.type === "CHALLENGE" && <label><input type="checkbox" checked={publicParticipant} onChange={e => setPublicParticipant(e.target.checked)} disabled={blocked} /><span>Show my public name and profile photo in the Challenge participants preview after submission. Optional. My application answers and documents stay private, and withdrawing removes my public participation.</span></label>}{opportunity.type==="JOB" && !consent && <p>Confirm sharing to enable submission.</p>}<p>Your profile must be complete before submission. {opportunity.type === "JOB" ? "You can check your submission or withdraw here." : "You can track the decision or withdraw here."}</p></div><div className="bw-op-actions"><button className="bw-op-secondary" type="button" disabled={blocked} onClick={() => void action(signal => api.save(opportunity.id, payload("SAVE"), signal))}>Save draft</button><button className="bw-op-primary" type="button" disabled={blocked || !!opportunity.submissionPending || !consent || eligibilityIncomplete || Boolean(challenge&&opportunity.details?.competition&&accepted!==termsKey)} onClick={() => void action(signal => api.save(opportunity.id, payload("SUBMIT"), signal))}>{busy ? "Saving…" : "Submit application"}</button></div></>}
          </>}
        </section>}
        {app && <ScholarshipAward key={app.id + app.version} app={app} blocked={blocked} confirmInterview={() => action(signal => api.confirmScholarshipInterview(app.id, app.version, signal), "Interview confirmation sent.")} respond={response => action(signal => api.respondToOffer(app.id, { expectedVersion: app.version, response }, signal))} />}
        {advancedJobs && app?.jobStage && <Hiring key={app.id} id={app.id} onChange={load}/>}
        {app && <ApplicationHistory events={app.events} />}
      </div><aside className="bw-op-surface bw-op-side"><h2>{app?.status === "SUBMITTED" ? "You’re on your way" : "Your next step"}</h2><p>{opportunity.type === "JOB" && !advancedJobs ? "Hiring decisions are handled outside BrightWay." : app?.status && app.status !== "DRAFT" ? "Check this page for decisions and feedback from the organization." : "Your application stays private between you and authorized organization staff."}</p><Link to="/opportunities?view=applications">View all my applications →</Link>
        {app && app.status !== "WITHDRAWN" && (opportunity.type !== "JOB" || (app.status !== "DRAFT" && app.canWithdraw !== false && !["REJECTED","HIRED","OFFER_DECLINED"].includes(app.jobStage))) && <div className="bw-op-withdraw">{withdrawOpen ? <><p>Withdraw this application? {app.status === "SELECTED" && app.opportunity?.type === "SCHOLARSHIP" && "You will release your award place. "}This cannot be undone.</p><button type="button" disabled={busy} onClick={() => void action(signal => api.withdraw(app.id, app.version, signal))}>Confirm withdrawal</button><button type="button" disabled={busy} onClick={() => setWithdrawOpen(false)}>Keep application</button></> : <button type="button" disabled={busy} onClick={() => setWithdrawOpen(true)}>Withdraw application</button>}</div>}
      </aside></div>
    </>}
  </section>;
}
