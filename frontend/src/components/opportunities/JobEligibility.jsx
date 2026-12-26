import { useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";
import "./job-discovery.css";

const labels = { MEETS:"Meets", DOES_NOT_MEET:"Does not meet", UNSURE:"Unsure · needs verification" };
export function JobBookmark({job, label = "job"}) {
  const [saved,setSaved] = useState(job.saved), [pending,setPending] = useState(false), [error,setError] = useState("");
  async function toggle() {
    setPending(true);
    setError("");
    try { setSaved((await api.setSaved(job.id,!saved)).saved); }
    catch(e) { setError(e.message); }
    finally { setPending(false); }
  }
  return <><button className="bw-op-secondary" type="button" disabled={pending} onClick={toggle}>{saved ? "Remove saved " + label : "Save " + label}</button>
    {error && <p role="alert">{error}</p>}</>;
}
export default function JobEligibility({criteria,declarations,editable,disabled,onChange,questions=[],answers={},files=[],issue,changed}) {
  const [profile,setProfile] = useState(null), [message,setMessage] = useState("");
  async function preview() {
    setMessage("Loading profile…");
    try { setProfile(await api.applicationProfile()); setMessage(""); }
    catch(e) { setMessage(e.message); }
  }
  const missing = questions.filter(q => {
    if (q.type === "FILE_UPLOAD") return !files.some(f=>f.questionId===q.id);
    const v = answers[q.id];
    return v == null || (typeof v==="string" && !v.trim()) || (Array.isArray(v) && !v.length);
  });
  const required = criteria.filter(c=>c.required);
  const count = required.length + questions.filter(q=>q.required).length;
  const remaining = required.filter(c=>!declarations[c.id]).length + missing.filter(q=>q.required).length;
  return <section className="bw-job-review bw-op-surface">
    <h3>Job eligibility</h3>
    {changed && <p role="alert">This job was republished. Review the new terms and confirm your answers again.</p>}
    <p>Answers are self-declared. The hiring team may verify them. Unsure answers and unmet preferences allow submission.</p>
    {criteria.map(c=><label key={c.id}>{c.label} · {c.required ? "Mandatory" : "Preferred"}
      {editable ? <select disabled={disabled} value={declarations[c.id] || ""} onChange={e=>onChange(c.id,e.target.value)}>
        <option value="">Choose an answer</option>
        {Object.entries(labels).map(([key,value])=><option key={key} value={key}>{value}</option>)}
      </select> : <strong>{labels[declarations[c.id]] || "No declaration"}</strong>}
    </label>)}
    {editable && <>
      <p role="status">{count-remaining} of {count} required items answered. {issue}</p>
      {missing.map(q=><span key={q.id}>{q.required ? "Missing" : "Optional"} · {q.label}</span>)}
      <details><summary>Review answers and attachments</summary>
        {questions.map(q=><p key={q.id}>{q.label} · {missing.includes(q) ? "Missing" : q.type==="FILE_UPLOAD" ? "Attached" : [].concat(answers[q.id]).join(", ")}</p>)}
      </details>
      <button type="button" className="bw-op-secondary" onClick={preview} disabled={disabled || message==="Loading profile…"}>Preview shared profile</button>
      {message && <p role="status">{message}</p>}
      {profile && <div><strong>{profile.name} · {profile.username}</strong><p>{profile.headline}</p>
        <p>{[profile.location?.locality,profile.location?.countryCode].filter(Boolean).join(", ")}</p>
        <p>Self-reported skills and interests · {[...profile.skills,...profile.interests].join(", ")}</p>
        <h4>Verified credentials</h4>
        {profile.credentials.map(c=><p key={c.id}>{c.title} · {c.organization} · Verified by {c.verifiedBy}</p>)}
        {!profile.credentials.length && <p>No verified credentials.</p>}</div>}
    </>}
  </section>;
}
