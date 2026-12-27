import { useState } from "react";

const labels = { WAITLISTED: "On the waitlist", OFFERED: "Offer awaiting response", ACCEPTED: "Accepted • awaiting confirmation", CONFIRMED: "Award confirmed", DECLINED: "Offer declined" };

export default function ScholarshipAward({ app, blocked, manage, respond, confirmInterview }) {
  const [response, setResponse] = useState("");
  const { interview, interviewAssessment, awardStage, offerLetter, status } = app;
  if (status === "WITHDRAWN" || (!manage && !interview && !awardStage)) return null;
  const closed = ["CANCELLED", "REMOVED"].includes(app.opportunity?.status);
  const disabled = blocked || closed;
  const shortlist = manage && status === "SHORTLISTED" && !awardStage;
  if (manage && !shortlist && !awardStage && status !== "SELECTED") return null;
  return <section className="bw-op-surface bw-award">
    <h3>{labels[awardStage] || (status === "SELECTED" ? "Scholarship offer" : "Scholarship interview")}</h3>
    {closed && <p>This scholarship is no longer active.</p>}
    {awardStage && app.awardUpdatedAt && <small>Updated {new Date(app.awardUpdatedAt).toLocaleString()}</small>}
    {interview && <p><strong>Interview</strong> · {new Date(interview.startsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "long" })}<br />{interview.location}</p>}
    {interview?.confirmedAt && <p role="status">Attendance confirmed for this interview.</p>}
    {confirmInterview && app.canConfirmInterview &&
      <button className="bw-op-primary" type="button" disabled={disabled} onClick={confirmInterview}>
        Confirm interview attendance
      </button>}
    {interviewAssessment && <p>Private interview score · {interviewAssessment.score}/100<br />{interviewAssessment.notes}</p>}
    {shortlist && !interviewAssessment && <>
      <form onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        manage("INVITE", { startsAt: new Date(data.get("time")).toISOString(), location: data.get("location") });
      }}>
        <label>Interview time ({Intl.DateTimeFormat().resolvedOptions().timeZone})<input type="datetime-local" name="time" required defaultValue={interview && new Date(Date.parse(interview.startsAt) - new Date(interview.startsAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16)} /></label>
        <label>Venue or meeting link<input name="location" required maxLength={500} defaultValue={interview?.location} /></label>
        <button className="bw-op-primary" disabled={disabled}>{interview ? "Reschedule interview" : "Send invitation"}</button>
      </form>
      {interview && <>
        <button type="button" className="bw-op-secondary" disabled={disabled} onClick={() => { if (window.confirm("Cancel this interview and notify the applicant?")) manage("CANCEL_INTERVIEW"); }}>Cancel interview</button>
        <form onSubmit={e => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          manage("SCORE", { score: Number(data.get("score")), notes: data.get("notes") });
        }}>
          <label>Interview score (0–100)<input required name="score" type="number" min="0" max="100" /></label>
          <label>Private assessment<textarea required name="notes" maxLength={2000} /></label>
          <small>Submit once after the interview starts. This score is separate from the application ranking.</small>
          <button className="bw-op-primary" disabled={disabled}>Record final score</button>
        </form>
      </>}
    </>}
    {shortlist && (!interview || interviewAssessment) && <button type="button" className="bw-op-secondary" disabled={disabled} onClick={() => manage("WAITLIST")}>Add to waitlist</button>}
    {manage && awardStage === "WAITLISTED" && <p>Choose Selected below to promote this applicant and issue an offer when a place is available.</p>}
    {manage && status === "SELECTED" && !awardStage && <button type="button" className="bw-op-primary" disabled={disabled} onClick={() => manage("ISSUE")}>Issue offer letter</button>}
    {offerLetter && <details open={awardStage === "OFFERED"}><summary>Scholarship offer letter</summary>
      <p style={{ whiteSpace: "pre-wrap" }}>{offerLetter}</p>
      <a download="scholarship-offer.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent(offerLetter)}>Download letter</a>
    </details>}
    {respond && awardStage === "OFFERED" && <form onSubmit={e => { e.preventDefault(); respond(response); }}>
      <label>Your response<select required value={response} onChange={e => setResponse(e.target.value)}><option value="">Choose a response</option><option value="ACCEPTED">Accept offer</option><option value="DECLINED">Decline offer</option></select></label>
      <small>Your response is final. Declining releases your place.</small>
      <button disabled={!response || disabled} className="bw-op-primary">Confirm response</button>
    </form>}
    {manage && awardStage === "ACCEPTED" && <button className="bw-op-primary" type="button" disabled={disabled} onClick={() => manage("CONFIRM")}>Confirm award</button>}
  </section>;
}
