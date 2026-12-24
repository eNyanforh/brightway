import { useState } from "react";
import { Link } from "react-router-dom";

const statusLabel = value => value?.replaceAll("_", " ").toLowerCase() || "Unknown";
const time = value => value ? new Date(value).toLocaleString("en-GB") : "No deadline set";
const active = ["SCHEDULED", "CONFIRMED", "RESCHEDULE_REQUESTED"];
const money = (amount, currency) => amount == null ? "In-kind or non-fixed award" : `${currency} ${amount}`;

export default function ScholarshipLifecycle({ app, mode, disabled, submit }) {
  const data = app.scholarshipLifecycle;
  if (!data) return null;
  const owner = mode === "owner", admin = mode === "admin";
  const send = command => submit({ ...command, expectedVersion: app.version });
  return <section className="bw-op-surface bw-scholarship-lifecycle">
    <h3>Scholarship progress</h3>
    <Interviews key={`interviews-${app.version}`} data={data} owner={owner} admin={admin} disabled={disabled} send={send} />
    <References key={`references-${app.version}`} data={data} owner={owner} admin={admin} disabled={disabled} send={send} />
    {data.award && <Award key={`award-${app.version}`} data={data} owner={owner} admin={admin} disabled={disabled} send={send} />}
    {data.events.length > 0 && <details><summary>Scholarship activity</summary><ol className="bw-scholarship-activity">{data.events.map(event => <li key={event.id}><p>{event.message}</p><small>{time(event.createdAt)}</small></li>)}</ol></details>}
  </section>;
}
function Interviews({ data, owner, admin, disabled, send }) {
  const current = data.interviews.find(i => active.includes(i.status));
  const [start, setStart] = useState(""), [duration, setDuration] = useState(30), [mode, setMode] = useState("ONLINE"), [instructions, setInstructions] = useState("");
  const [response, setResponse] = useState(""), [message, setMessage] = useState(""), [outcome, setOutcome] = useState("COMPLETED"), [notes, setNotes] = useState(""), [cancelMessage, setCancelMessage] = useState("");
  return <section className="bw-scholarship-check">
    <h4>Interviews {data.interviewRequired && <span className="bw-op-status">Required for selection</span>}</h4>
    {!data.interviews.length && <p>No interview scheduled yet.</p>}
    {data.interviewComplete && <p>Required interview completed.</p>}
    {data.interviews.map(i => <article className="bw-scholarship-record" key={i.id}><div className="bw-op-section-title"><strong>{time(i.startsAt)}</strong><span className="bw-op-status">{statusLabel(i.status)}</span></div>
      <p>{statusLabel(i.mode)} · {i.durationMinutes} minutes</p><p>{i.instructions}</p>
      {i.applicantMessage && <p>Applicant response: {i.applicantMessage}</p>}
      {i.outcomeMessage && <p>Outcome: {i.outcomeMessage}</p>}
      {admin && i.internalNotes && <p>Internal notes: {i.internalNotes}</p>}
    </article>)}
    {owner && current && data.canRespondInterview && <form onSubmit={e => { e.preventDefault(); send({ action: "RESPOND_INTERVIEW", interviewId: current.id, response, message }); }}>
      <label>Interview response<select required value={response} disabled={disabled} onChange={e => setResponse(e.target.value)}><option value="">Choose response</option><option value="CONFIRMED">Confirm attendance</option><option value="RESCHEDULE_REQUESTED">Request another time</option><option value="DECLINED">Decline interview</option></select></label>
      <label>Message to organization<textarea required={response === "RESCHEDULE_REQUESTED"} maxLength={500} value={message} disabled={disabled} onChange={e => setMessage(e.target.value)} /></label>
      <button type="submit" className="bw-op-primary" disabled={disabled || !response || response === current.status || (response === "RESCHEDULE_REQUESTED" && !message.trim())}>Save interview response</button>
    </form>}
    {admin && data.canSchedule && <form onSubmit={e => { e.preventDefault(); if (start && Number.isFinite(+new Date(start))) send({ action: "SCHEDULE_INTERVIEW", startsAt: new Date(start).toISOString(), durationMinutes: Number(duration), mode, instructions }); }}>
      <h5>{current ? "Reschedule interview" : "Schedule interview"}</h5>
      <p>Times use your local timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Rescheduling replaces the current appointment.</p>
      <div className="bw-op-field-row"><label>Interview start<input type="datetime-local" required disabled={disabled} value={start} onChange={e => setStart(e.target.value)} /></label><label>Duration (minutes)<input type="number" min="15" max="180" required disabled={disabled} value={duration} onChange={e => setDuration(e.target.value)} /></label></div>
      <label>Interview mode<select value={mode} disabled={disabled} onChange={e => setMode(e.target.value)}><option value="ONLINE">Online</option><option value="IN_PERSON">In person</option><option value="PHONE">Phone</option></select></label>
      <label>Location or joining instructions<textarea maxLength={1000} required value={instructions} disabled={disabled} onChange={e => setInstructions(e.target.value)} /></label>
      <button className="bw-op-secondary" type="submit" disabled={disabled || !start || !instructions.trim()}>{current ? "Reschedule interview" : "Schedule interview"}</button>
    </form>}
    {admin && current && data.canManageInterviews && <form onSubmit={e => { e.preventDefault(); send({ action: "CANCEL_INTERVIEW", interviewId: current.id, message: cancelMessage }); }}>
      <label>Cancellation reason<textarea required maxLength={1000} disabled={disabled} value={cancelMessage} onChange={e => setCancelMessage(e.target.value)} /></label>
      <button className="bw-op-secondary" type="submit" disabled={disabled || !cancelMessage.trim()}>Cancel interview</button>
    </form>}
    {admin && current?.status === "CONFIRMED" && data.canManageInterviews && <form onSubmit={e => { e.preventDefault(); send({ action: "RECORD_INTERVIEW", interviewId: current.id, outcome, notes, message }); }}>
      <h5>Record interview outcome</h5><p>Available after the scheduled interview ends. Refresh the application after the scheduled end time.</p>
      <label>Outcome<select value={outcome} disabled={disabled} onChange={e => setOutcome(e.target.value)}><option value="COMPLETED">Completed</option><option value="NO_SHOW">Applicant did not attend</option></select></label>
      <label>Internal interview notes<textarea required maxLength={2000} disabled={disabled} value={notes} onChange={e => setNotes(e.target.value)} /></label>
      <label>Applicant-facing outcome<textarea required maxLength={1000} disabled={disabled} value={message} onChange={e => setMessage(e.target.value)} /></label>
      <button className="bw-op-primary" type="submit" disabled={disabled || !notes.trim() || !message.trim() || !data.canRecordInterview}>Record outcome</button>
    </form>}
  </section>;
}
function References({ data, owner, admin, disabled, send }) {
  const [username, setUsername] = useState(""), [consent, setConsent] = useState(false), [nominationMessage, setNominationMessage] = useState("");
  return <section className="bw-scholarship-check"><h4>Independent references</h4>
    {!data.references.length && <p>No independent references requested.</p>}
    {data.references.map(ref => <article key={ref.id} className="bw-scholarship-record">
      <div className="bw-op-section-title"><strong>@{ref.referee.username}</strong><span className="bw-op-status">{statusLabel(ref.status)}</span></div>
      {ref.status === "PENDING" && <p>Respond by {time(ref.expiresAt)}</p>}
      {!owner && ref.status === "SUBMITTED" && <><p>Relationship: {ref.relationship}</p><p>{ref.statement}</p></>}
      {owner && ref.status === "PENDING" && <button className="bw-op-text-button" type="button" disabled={disabled} onClick={() => send({ action: "REVOKE_REFERENCE", referenceId: ref.id })}>Revoke request</button>}
    </article>)}
    {admin && data.canRequestNomination && <form onSubmit={e => { e.preventDefault(); send({ action: "REQUEST_REFERENCE_NOMINATION", message: nominationMessage }); }}>
      <label>Request an independent reference from applicant<textarea required maxLength={900} value={nominationMessage} disabled={disabled} onChange={e => setNominationMessage(e.target.value)} /></label>
      <p>The applicant chooses their referee and consents to sharing limited information.</p>
      <button className="bw-op-secondary" type="submit" disabled={disabled || !nominationMessage.trim()}>Request reference nomination</button>
    </form>}
    {owner && <><p>Reference statements are confidential to the authorized reviewing organization. You can see the request status, not the statement.</p>
      {data.canRequestReference && <form onSubmit={e => { e.preventDefault(); send({ action: "REQUEST_REFERENCE", username: username.trim().replace(/^@/, ""), consent }); }}>
        <label>Referee’s BrightWay username<input required maxLength={31} placeholder="@username" disabled={disabled} value={username} onChange={e => setUsername(e.target.value)} /></label>
        <label className="bw-op-checkbox"><input type="checkbox" required checked={consent} disabled={disabled} onChange={e => setConsent(e.target.checked)} /> I consent to sharing my name, scholarship title and organization with this referee.</label>
        <button className="bw-op-secondary" disabled={disabled || !consent || !username.trim()} type="submit">Request private reference</button>
      </form>}
      <Link to="/scholarship-references">Reference requests sent to me</Link>
    </>}
  </section>;
}
function Award({ data, owner, admin, disabled, send }) {
  const award = data.award;
  const [response, setResponse] = useState(""), [message, setMessage] = useState(""), [amount, setAmount] = useState(""), [reference, setReference] = useState(""), [description, setDescription] = useState(""), [fulfilled, setFulfilled] = useState("");
  const [voidId, setVoidId] = useState(""), [reason, setReason] = useState("");
  const cash = award.amount != null;
  return <section className="bw-scholarship-check"><div className="bw-op-section-title"><h4>Scholarship award</h4><span className="bw-op-status">{statusLabel(award.status)}</span></div>
    <p><strong>{money(award.amount, award.currency)}</strong></p>
    {award.status === "OFFERED" && <p>{award.overdue ? "Response deadline has passed." : award.responseDeadline ? `Respond by ${time(award.responseDeadline)}` : "No response deadline was set for this historical offer."}</p>}
    {award.message && <p>{award.message}</p>}
    {owner && data.canRespondAward && <form onSubmit={e => { e.preventDefault(); send({ action: "RESPOND_AWARD", response, message }); }}>
      <label>Award response<select required value={response} disabled={disabled} onChange={e => setResponse(e.target.value)}><option value="">Choose response</option>{!award.overdue && <option value="ACCEPTED">Accept award</option>}<option value="DECLINED">Decline award</option></select></label>
      <label>Message (optional)<textarea maxLength={1000} value={message} disabled={disabled} onChange={e => setMessage(e.target.value)} /></label>
      <p>Declining releases the award allocation. Acceptance is not a payment confirmation.</p>
      <button type="submit" className="bw-op-primary" disabled={disabled || !response}>Confirm award response</button>
    </form>}
    {cash && <div className="bw-scholarship-stats"><div><strong>{money(award.recordedAmount, award.currency)}</strong><span>Recorded fulfillment</span></div><div><strong>{money(award.remainingAmount, award.currency)}</strong><span>Remaining</span></div></div>}
    <h5>Fulfillment records</h5><p>These are organization-recorded external fulfillments, not transfers processed by BrightWay.</p>
    {!award.disbursements.length && <p>No fulfillment recorded.</p>}
    {award.disbursements.map(entry => <article className="bw-scholarship-record" key={entry.id}><div className="bw-op-section-title"><strong>{entry.kind === "CASH" ? money(entry.amount, entry.currency) : "In-kind fulfillment"}</strong><span className="bw-op-status">{entry.voidedAt ? "Voided" : "Recorded"}</span></div><p>{entry.description} · {time(entry.fulfilledAt)}</p>{admin && <p>Reference: {entry.reference}{entry.voidReason ? ` · Correction: ${entry.voidReason}` : ""}</p>}
      {admin && data.canManageAward && award.status === "ACCEPTED" && !entry.voidedAt && <button className="bw-op-text-button" type="button" disabled={disabled} onClick={() => { setVoidId(entry.id); setReason(""); }}>Correct record</button>}</article>)}
    {admin && data.canManageAward && award.status === "ACCEPTED" && <>
      {voidId && <form onSubmit={e => { e.preventDefault(); send({ action: "VOID_FULFILLMENT", disbursementId: voidId, reason }); }}><label>Correction reason<textarea required maxLength={500} disabled={disabled} value={reason} onChange={e => setReason(e.target.value)} /></label><button type="submit" className="bw-op-secondary" disabled={disabled || !reason.trim()}>Void record</button><button type="button" className="bw-op-text-button" onClick={() => setVoidId("")}>Cancel correction</button></form>}
      {(!cash || Number(award.remainingAmount) > 0) && <form onSubmit={e => { e.preventDefault(); if (fulfilled && Number.isFinite(+new Date(fulfilled))) send({ action: "RECORD_FULFILLMENT", kind: cash ? "CASH" : "IN_KIND", ...(cash ? { amount: Number(amount).toFixed(2) } : {}), reference, description, fulfilledAt: new Date(fulfilled).toISOString() }); }}>
        <h5>Record external fulfillment</h5>
        {cash && <label>Amount ({award.currency})<input type="number" min="0.01" step="0.01" max={award.remainingAmount} required value={amount} disabled={disabled} onChange={e => setAmount(e.target.value)} /></label>}
        <label>External reference (no banking or account details)<input required maxLength={120} value={reference} disabled={disabled} onChange={e => setReference(e.target.value)} /></label>
        <label>Applicant-visible description<textarea required maxLength={500} value={description} disabled={disabled} onChange={e => setDescription(e.target.value)} /></label>
        <label>Fulfilled at<input type="datetime-local" required value={fulfilled} disabled={disabled} onChange={e => setFulfilled(e.target.value)} /></label>
        <button className="bw-op-primary" type="submit" disabled={disabled || !reference.trim() || !description.trim() || !fulfilled || (cash && !amount)}>Record fulfillment</button>
      </form>}
    </>}
    {admin && data.canManageAward && (award.status === "OFFERED" || (award.status === "ACCEPTED" && (award.complete || award.activeRecords === 0))) && <form onSubmit={e => { e.preventDefault(); send({ action: award.status === "OFFERED" && award.overdue ? "EXPIRE_AWARD" : award.complete ? "COMPLETE_AWARD" : "CANCEL_AWARD", message }); }}>
      <label>{award.status === "OFFERED" && award.overdue ? "Expiration message" : award.complete ? "Completion message" : "Cancellation message"}<textarea required maxLength={1000} value={message} disabled={disabled} onChange={e => setMessage(e.target.value)} /></label>
      {(award.complete || award.activeRecords === 0) && <button type="submit" className="bw-op-secondary" disabled={disabled || !message.trim()}>{award.status === "OFFERED" && award.overdue ? "Expire overdue offer" : award.complete ? "Complete award" : "Cancel award"}</button>}
    </form>}
  </section>;
}
