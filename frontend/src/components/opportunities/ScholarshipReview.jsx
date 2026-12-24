import { useState } from "react";
import { reviewerCountValid } from "../../../../shared/scholarship-selection.mjs";
import ScholarshipEligibility from "./ScholarshipEligibility";
import { opportunitiesApi as api } from "../../api/opportunities";

export default function ScholarshipReview({ app, organizationId, blocked, perform, onSaved }) {
  const review = app.scholarshipReview;
  return <section className="bw-op-surface">
    <h3>Scholarship review</h3>
    <ScholarshipEligibility details={app.opportunitySnapshot?.details || app.opportunity.details} declarations={app.scholarshipDeclarations || {}} screening={app.scholarshipScreening} readOnly />
    <p>Review method: {review.method.replaceAll("_", " ").toLowerCase()} · {review.summary.completed} of {review.summary.assigned} assessments completed</p>
    {review.summary.unavailable > 0 && <p role="alert">One or more assigned reviewers no longer have access. Replace them before making a decision.</p>}
    {review.summary.complete && <p>Score: {review.summary.score}/100 · {review.summary.recommended ? "Eligible and recommended" : "Not recommended for selection"}</p>}
    {review.canAssign && <Assignment key={app.version} app={app} disabled={blocked} save={body => perform(signal => api.assignScholarshipReviewers(organizationId, app.id, body, signal), onSaved)} />}
    {review.canAssess && <Assessment key={app.version} app={app} disabled={blocked} save={body => perform(signal => api.assessScholarship(organizationId, app.id, body, signal), onSaved)} />}
    {review.reviews?.some(r => r.completedAt) && <section><h4>Committee assessments (administrator only)</h4>{review.reviews.filter(r => r.completedAt).map(r => <article className="bw-scholarship-check" key={r.id}><strong>{review.candidates.find(c => c.id === r.membershipId)?.name || "Reviewer"}</strong><p>{r.score}/100 · {r.eligible ? "Required criteria confirmed" : "Required criteria not confirmed"} · {r.recommended ? "Recommended" : "Not recommended"}</p><p>{r.assessment.notes}</p>{review.criteria.map(c => <p key={c.id}>{c.label}: {r.assessment.checks[c.id]?.replaceAll("_", " ").toLowerCase() || "Not recorded"}</p>)}{review.rubric.map(rubric => <p key={rubric.id}>{rubric.label}: {r.assessment.scores[rubric.id]}/100</p>)}</article>)}</section>}
  </section>;
}
function Assignment({ app, disabled, save }) {
  const { scholarshipReview: review } = app;
  const [ids, setIds] = useState(() => review.reviews.map(r => r.membershipId));
  return <form className="bw-scholarship-check" onSubmit={e => { e.preventDefault(); save({ expectedVersion: app.version, membershipIds: ids }); }}>
    <h4>Assign reviewers</h4><p>{review.method === "COMMITTEE" ? "Select 2–10 authorized reviewers." : "Select one authorized reviewer."} Only assigned staff can view this application and its documents.</p>
    {review.candidates.map(c => <label key={c.id}><input type={review.method === "COMMITTEE" ? "checkbox" : "radio"} name="scholarship-reviewer" checked={ids.includes(c.id)} disabled={disabled} onChange={e => setIds(old => review.method === "COMMITTEE" ? e.target.checked ? [...old, c.id] : old.filter(i => i !== c.id) : [c.id])} /> {c.name} (@{c.username})</label>)}
    <button type="submit" className="bw-op-secondary" disabled={disabled || !reviewerCountValid(review.method, ids.length)}>Save reviewer assignments</button>
  </form>;
}
function Assessment({ app, disabled, save }) {
  const { scholarshipReview: review } = app;
  const [checks, setChecks] = useState(review.ownAssessment?.checks || {});
  const [scores, setScores] = useState(review.ownAssessment?.scores || {});
  const [overall, setOverall] = useState(review.ownAssessment?.overallScore ?? "");
  const [recommendation, setRecommendation] = useState(review.ownAssessment?.recommendation || "");
  const [notes, setNotes] = useState(review.ownAssessment?.notes || "");
  const rubric = review.method === "SCORING_RUBRIC";
  return <form className="bw-scholarship-check" onSubmit={e => { e.preventDefault(); save({ expectedVersion: app.version, checks, scores, ...(rubric ? {} : { overallScore: Number(overall) }), recommendation, notes }); }}>
    <h4>{review.ownAssessment ? "Revise your assessment" : "Your assessment"}</h4>
    <p>Verify the supplied evidence. Do not mark a required criterion confirmed without sufficient evidence.</p>
    {review.criteria.map(c => <label key={c.id}>{c.label} · {c.priority.toLowerCase()} — {c.description}<select required value={checks[c.id] || ""} disabled={disabled} onChange={e => setChecks(old => ({ ...old, [c.id]: e.target.value }))}><option value="">Choose finding</option><option value="CONFIRMED">Confirmed</option><option value="NOT_MET">Not met</option><option value="UNVERIFIED">Insufficient evidence</option></select></label>)}
    {review.selectionCriteria.length > 0 && <div><strong>Published selection criteria</strong><ul>{review.selectionCriteria.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
    {rubric ? review.rubric.map(r => <label key={r.id}>{r.label} ({r.weight}%)<input type="number" min="0" max="100" step="1" required value={scores[r.id] ?? ""} disabled={disabled} onChange={e => setScores(old => { const next = { ...old }; if (e.target.value === "") delete next[r.id]; else next[r.id] = Number(e.target.value); return next; })} /></label>) :
      <label>Overall score (0–100)<input type="number" min="0" max="100" step="1" required value={overall} disabled={disabled} onChange={e => setOverall(e.target.value)} /></label>}
    <label>Recommendation<select required disabled={disabled} value={recommendation} onChange={e => setRecommendation(e.target.value)}><option value="">Choose recommendation</option><option value="RECOMMEND">Recommend</option><option value="DO_NOT_RECOMMEND">Do not recommend</option></select></label>
    <label>Internal evidence and assessment notes<textarea required rows={4} maxLength={2000} disabled={disabled} value={notes} onChange={e => setNotes(e.target.value)} /></label>
    <button type="submit" className="bw-op-primary" disabled={disabled || !recommendation || !notes.trim()}>Save assessment</button>
  </form>;
}
