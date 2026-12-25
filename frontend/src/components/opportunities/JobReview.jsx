import { jobLabels, jobRoles } from "../../../../shared/job-pipeline.mjs";

export default function JobReview({ app, disabled, save }) {
  const { role, canNote, moves, notes } = app.recruitment;
  return <section className="bw-op-surface bw-hiring">
    <p className="bw-op-eyebrow">{jobRoles[role] || "Primary administrator"}</p>
    <h3>Recruitment decision</h3>
    {moves.length ? <form onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const stage = data.get("stage"), message = data.get("message").trim();
      if (!message) { e.currentTarget.elements.message.focus(); return; }
      if (window.confirm("Move to " + jobLabels[stage] + " and send this message to the applicant?"))
        save({ action: "MOVE", stage, message });
    }}>
      <label>Next stage<select name="stage" required disabled={disabled}>
        <option value="">Choose a stage</option>
        {moves.map(stage => <option key={stage} value={stage}>{jobLabels[stage]}</option>)}
      </select></label>
      <label>Message to applicant<textarea name="message" required maxLength={1000} disabled={disabled} /></label>
      <small>Applicants can see this message. Final selection reserves a place. Returning a selected applicant to the shortlist releases it.</small>
      <button disabled={disabled} className="bw-op-primary">Update stage</button>
    </form> : <p>No stage changes available for this application and role.</p>}
    {(canNote || notes.length > 0) && <details><summary>Private recruitment notes ({notes.length})</summary>
      <p>Visible to the primary administrator, hiring managers and recruiters.</p>
      {canNote && <form onSubmit={e => {
        e.preventDefault();
        const body = new FormData(e.currentTarget).get("body").trim();
        if (body) save({ action: "NOTE", body });
      }}>
        <label>Private note<textarea name="body" maxLength={2000} required disabled={disabled} /></label>
        <button className="bw-op-secondary" disabled={disabled}>Add private note</button>
      </form>}
      {notes.map(n => <article key={n.id}><strong>{n.authorName}</strong> · <time dateTime={n.createdAt}>{new Date(n.createdAt).toLocaleString()}</time><p>{n.body}</p></article>)}
    </details>}
  </section>;
}
