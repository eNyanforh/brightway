import { useState } from "react";
import { schoolApi } from "../../api/grade-school";

export default function SchoolAssignment({ task, registrationId, subject, onClose }) {
  const [attempts,setAttempts] = useState(task.attempts);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    try {
      const answer = new FormData(form).get("answer");
      const saved = await schoolApi.answer(registrationId,{assessmentId:task.id,answer});
      setAttempts(rows=>[saved,...rows]);
      form.reset();
    } catch (e) {
      if ([401,403,404].includes(e.status)) onClose();
      else setError(e.message);
    } finally { setBusy(false); }
  }
  return <article className="bw-school-card">
    <h5>{subject} · {task.title}</h5>
    <p>{task.closed ? "Closed" : "Due"} {new Date(task.deadline).toLocaleString()} · {task.maxScore} points</p>
    <p className="bw-school-written">{task.instructions}</p>
    {!task.closed && <form className="bw-school-form" onSubmit={submit}>
      <label>Your answer<textarea name="answer" required maxLength={8000} disabled={busy}/></label>
      <button className="bw-school-primary" disabled={busy}>{busy ? "Submitting…" : "Submit answer"}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <p role="status">{attempts.length ? "Latest submission · Attempt "+attempts[0].revision : "No answer submitted"}</p>
    {attempts.map(row=><details key={row.id}>
      <summary>Attempt {row.revision} · {new Date(row.submittedAt).toLocaleString()}</summary>
      <p className="bw-school-written">{row.answer}</p>
    </details>)}
  </article>;
}
