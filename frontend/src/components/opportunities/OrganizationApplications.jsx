import { AssignedChallenge } from "./Participation";
import { Link, useSearchParams } from "react-router-dom";
import Hiring from "./Hiring";
import { JobContact } from "./JobContact";
import JobEligibility from "./JobEligibility";
import RecruitmentBoard from "./RecruitmentBoard";
import { jobLabels } from "../../../../shared/job-pipeline.mjs";
import { awardLabels } from "./award-labels";
import ScholarshipAward from "./ScholarshipAward";
import { useCallback, useEffect, useRef, useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";
import { APPLICATION_STATUSES } from "../../../../shared/opportunities.mjs";
import JobReview from "./JobReview";
import ApplicationQuestions from "./ApplicationQuestions";
import ScholarshipReview from "./ScholarshipReview";
import ScholarshipDashboard from "./ScholarshipDashboard";
import ApplicationHistory from "./ApplicationHistory";
import ChallengeApplicationPosts from "./ChallengeApplicationPosts";
import "./opportunities.css";
// Enabled only by the isolated deferred-workflow browser fixture.
const advancedJobs = import.meta.env.DEV && import.meta.env.MODE === "post-mvp-regression";
const transitions = { SUBMITTED: ["UNDER_REVIEW", "SHORTLISTED", "SELECTED", "NOT_SELECTED"], UNDER_REVIEW: ["SHORTLISTED", "SELECTED", "NOT_SELECTED"], SHORTLISTED: ["UNDER_REVIEW", "SELECTED", "NOT_SELECTED"] };
export default function OrganizationApplications({ organization, role, disabled = false }) {
  const [params, setParams] = useSearchParams();
  const target = ["challenge","review", "vacancy", "hiring", "hiringJob"].find(key => params.get(key));
  const value = target && params.get(target);
  const clear = () => {
    const next = new URLSearchParams(params);
    for (const key of ["challenge","review", "vacancy", "hiring", "hiringJob"]) next.delete(key);
    setParams(next, { replace: true });
  };
  const [filter, setFilter] = useState("");
  if(target==="challenge"&&!disabled)return <><button type="button" className="bw-op-secondary" onClick={clear}>All applications</button><AssignedChallenge key={organization.id+value} id={value} host={organization.id}/></>;
  return <section className="bw-op-workspace"><header className="bw-op-workspace-heading"><div><p className="bw-op-eyebrow">APPLICANT WORKSPACE</p><h2>Applications</h2><p>Review private responses and keep applicants informed.</p></div><label>Status<select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All submissions</option>{!advancedJobs && <option value="CLOSED">Closed vacancies</option>}{Object.entries(APPLICATION_STATUSES).filter(([s]) => s !== "DRAFT").map(([s, label]) => <option key={s} value={s}>{label}</option>)}</select></label></header>{target && <button className="bw-op-text-button" onClick={clear}>View all applications</button>}
    <ReviewQueue key={JSON.stringify([organization.id, filter, target, value])} target={target} value={value} organization={organization} filter={filter} disabled={disabled} role={role} /></section>;
}
function ReviewQueue({ organization, filter, disabled, role, target, value }) {
  const [page, setPage] = useState(null), [error, setError] = useState(null), [busy, setBusy] = useState(false), [app, setApp] = useState(null), [feedback, setFeedback] = useState(""), [decision, setDecision] = useState("");
  const [hiring, setHiring] = useState(advancedJobs && target === "vacancy"), [selected, setSelected] = useState(target === "vacancy" ? { id: value } : {});
  const [dashboard, setDashboard] = useState(false);
  const opened = useRef(false);
  const request = useRef(null), lock = useRef(false);
  const load = useCallback(async (cursor) => { if (lock.current) return; lock.current = true; setBusy(true); const c = new AbortController(); request.current?.abort(); request.current = c;
    try {
      if (target === "review" && !cursor && !opened.current) {
        const detail = await api.review(organization.id, value, c.signal);
        if (c.signal.aborted) return;
        opened.current = true;
        setApp(detail);
      }
      const data = await api.reviews(organization.id, { status: filter, cursor }, c.signal); if (!c.signal.aborted) { setPage(old => cursor && old ? { ...data, items: [...old.items, ...data.items] } : data); setError(null); } }
    catch (e) { if (!c.signal.aborted) { setError(e); if ([401, 403, 404].includes(e.status)) { setApp(null); setPage(null); } } }
    finally { if (!c.signal.aborted) { lock.current = false; setBusy(false); } }
  }, [organization.id, filter, target, value]);
  useEffect(() => { let active = true; queueMicrotask(() => { if (active) void load(); }); return () => { active = false; request.current?.abort(); }; }, [load]);
  async function perform(work, success) {
    if (lock.current) return; lock.current = true; setBusy(true); const c = new AbortController(); request.current = c;
    try { const result = await work(c.signal); if (!c.signal.aborted) { setError(null); success(result); } }
    catch (e) { if (!c.signal.aborted) { setError(e); if ([401, 403, 404].includes(e.status)) { setApp(null); setPage(null); } } }
    finally { if (!c.signal.aborted) { lock.current = false; setBusy(false); } }
  }
  const blocked = disabled || busy || Boolean(error && error.status !== 400);
  const openReview = id => void perform(signal => api.review(organization.id, id, signal), data => { setApp(data); setFeedback(""); setDecision(""); });
  const saveReview = data => { setApp(data); setFeedback(""); setDecision(""); setPage(old => old ? ({ ...old, items: old.items.map(row => row.id === data.id ? data : row).filter(row => !filter || row.status === filter) }) : old); };
  const scholarship = app?.scholarshipReview;
  const closed = ["CANCELLED", "REMOVED"].includes(app?.opportunity?.status);
  const allowedTransitions = closed || (scholarship && app.interview && !app.interviewAssessment) ? [] : scholarship ? (transitions[app.status] || []).filter(status =>
    status === "UNDER_REVIEW" ? app.status === "SHORTLISTED" :
      scholarship.summary.complete && (status === "NOT_SELECTED" || scholarship.summary.recommended)) : (transitions[app?.status] || []).filter(status=>app?.canFinalizeChallenge!==false||!["SELECTED","NOT_SELECTED"].includes(status));
  return <>
    {error && <div className="bw-op-feedback" role="alert"><p>{error.message}</p><button type="button" disabled={busy} onClick={() => { setApp(null); setFeedback(""); void load(); }}>Reload application queue</button></div>}
    {!page && !error && <p role="status">Loading applications…</p>}
    {advancedJobs && !app && !dashboard && !hiring && <Hiring org={organization.id} target={target === "hiring" ? value : undefined} vacancy={target === "hiringJob" ? value : undefined}/>}
    {advancedJobs && !app && !dashboard && <button type="button" className="bw-op-secondary" disabled={blocked} onClick={() => setHiring(old => !old)}>{hiring ? "Back to all applications" : "Job recruitment"}</button>}
    {advancedJobs && !app && hiring && <RecruitmentBoard organizationId={organization.id} blocked={blocked} onReview={openReview} selected={selected} setSelected={setSelected} />}
    {role === "PRIMARY_ADMIN" && !app && !hiring && <button type="button" className="bw-op-secondary" disabled={blocked} onClick={() => setDashboard(old => !old)}>{dashboard ? "Back to all applications" : "Scholarship selection dashboard"}</button>}
    {!app && dashboard && <ScholarshipDashboard organizationId={organization.id} disabled={blocked} onReview={openReview} />}
    {!app && !dashboard && !hiring && page?.items.length === 0 && <div className="bw-op-empty"><h3>No applications here yet</h3><p>Submitted applications matching this status will appear here.</p></div>}
    {!app && !dashboard && !hiring && <div className="bw-op-review-list">{page?.items.map(row => <button type="button" className="bw-op-application-row" key={row.id} disabled={blocked} onClick={() => openReview(row.id)}><div><h3>{row.profileSnapshot?.name}</h3><p>{row.opportunitySnapshot?.title}</p><span>{new Date(row.submittedAt).toLocaleString("en-GB")}</span></div><span className={`bw-op-status bw-op-status-${row.status.toLowerCase()}`}>{row.status === "CLOSED" ? "Closed" : jobLabels[row.jobStage] || awardLabels[row.awardStage] || APPLICATION_STATUSES[row.status]}</span></button>)}</div>}
    {!app && !dashboard && !hiring && page?.nextCursor && <button type="button" className="bw-op-secondary" disabled={busy} onClick={() => void load(page.nextCursor)}>More applications</button>}
    {app && <section className="bw-op-review-detail"><button className="bw-op-text-button" type="button" disabled={busy} onClick={() => { setApp(null); setFeedback(""); }}>← Back to applications</button><div className="bw-op-section-title"><h3>{app.profileSnapshot?.name}</h3><span className="bw-op-status">{app.status === "CLOSED" ? "Closed" : jobLabels[app.jobStage] || awardLabels[app.awardStage] || APPLICATION_STATUSES[app.status]}</span></div><p>{app.profileSnapshot?.headline}</p><p>Applying for <strong>{app.opportunitySnapshot?.title}</strong></p>
      <section className="bw-op-surface"><h3>Professional profile at submission</h3><p>{[app.profileSnapshot?.location?.locality, app.profileSnapshot?.location?.countryCode].filter(Boolean).join(", ")}</p><p>Skills: {app.profileSnapshot?.skills?.join(", ")}</p><p>Interests: {app.profileSnapshot?.interests?.join(", ")}</p>{app.opportunity?.type === "JOB" && <>{app.profileSnapshot?.username && <Link to={"/" + encodeURIComponent(app.profileSnapshot.username)}>View public profile and current verification</Link>}
        <h4>Verified credentials at submission</h4>
        {!app.profileSnapshot?.credentials?.length && <p>No verified credentials were included.</p>}</>}
        {app.profileSnapshot?.credentials?.map(c => <p key={c.id}>{c.title} · {c.organization} · Verified by {c.verifiedBy}</p>)}</section>
      <ChallengeApplicationPosts readOnly requirements={app.opportunitySnapshot?.postRequirements || []} answers={app.answers} />
      {!advancedJobs && app.opportunity?.type === "JOB" && app.status !== "WITHDRAWN" &&
        <JobContact key={organization.id + app.id} app={app} organizationId={organization.id}/>}
      {app.jobEligibility?.criteria.length > 0 && <JobEligibility {...app.jobEligibility}/>}
      <ApplicationQuestions readOnly questions={app.opportunitySnapshot?.questions || []} answers={app.answers} files={app.files} applicationId={app.id} organizationId={organization.id} />
      {scholarship && <ScholarshipReview app={app} organizationId={organization.id} blocked={blocked} perform={perform} onSaved={saveReview} />}
      {scholarship && app.canReview && <ScholarshipAward key={app.id + app.version} app={app} blocked={blocked} manage={(action, fields) => perform(signal => api.manageAward(organization.id, app.id, { expectedVersion: app.version, action, ...fields }, signal), saveReview)} />}
      <ApplicationHistory events={app.events} />
      {!advancedJobs && app.opportunity?.type === "JOB" ? <p>Hiring decisions are handled outside BrightWay.</p> : advancedJobs && app.recruitment ? <JobReview key={app.id + app.version} app={app} disabled={blocked} save={body =>
        perform(signal => api.jobAction(organization.id, app.id, { ...body, expectedVersion: app.version }, signal), saveReview)} /> : app.canReview && allowedTransitions.length > 0 ? <form className="bw-op-surface" onSubmit={e => { e.preventDefault(); void perform(signal => api.decide(organization.id, app.id, { expectedVersion: app.version, status: decision, feedback }, signal), saveReview); }}><h3>Update application status</h3><label>Decision<select required value={decision} disabled={blocked} onChange={e => setDecision(e.target.value)}><option value="">Choose a status</option>{allowedTransitions.map(s => <option key={s} value={s}>{APPLICATION_STATUSES[s]}</option>)}</select></label><label>Message to applicant<textarea required={Boolean(scholarship)} rows={4} maxLength={1000} disabled={blocked} value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="This message will be visible to the applicant." /></label><button className="bw-op-primary" type="submit" disabled={blocked || !decision || (scholarship && !feedback.trim())}>{busy ? "Saving…" : scholarship && decision === "SELECTED" ? (app.awardStage === "WAITLISTED" ? "Promote and issue offer" : "Select and issue offer") : "Save decision"}</button></form> : <p>{closed ? "This opportunity is closed for review." : scholarship ? (app.canReview && app.interview && !app.interviewAssessment ? "Score or cancel the interview to continue." : app.canReview && transitions[app.status] ? "Complete reviewer assignments and assessments before making a decision." : "Scholarship decisions are made by the primary administrator.") : app.canReview ? "This application has reached a final status." : "Another authorized staff member must review your application."}</p>}
    </section>}
  </>;
}
