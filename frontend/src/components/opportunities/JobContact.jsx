import { useState } from "react";
import { Link } from "react-router-dom";
import { opportunitiesApi as api } from "../../api/opportunities";

import { blankContact } from "./job-contact-fields";

export function ContactFields({ value, change, disabled }) {
  const update = key => event => change({ ...value, [key]:event.target.value });
  return <fieldset disabled={disabled} style={{ minWidth:0 }}>
    <legend>Application contact details</legend>
    <p>Enter details for this vacancy only. Your private account details are never added automatically.</p>
    <label>Contact full name *<input required maxLength={120} value={value.name} onChange={update("name")} /></label>
    <label>Contact email *<input required type="email" maxLength={254} value={value.email} onChange={update("email")} /></label>
    <label>Contact phone (optional)<input type="tel" maxLength={32} value={value.phone} onChange={update("phone")} /></label>
    <label>Preferred contact method (optional)<select value={value.preferred} onChange={update("preferred")}>
      <option value="">No preference</option><option>BrightWay</option><option>Email</option><option>Phone</option>
    </select></label>
  </fieldset>;
}

export function JobContact({ app, organizationId }) {
  const [contact,setContact] = useState(app.jobContact);
  const [fields,setFields] = useState(blankContact);
  const [consent,setConsent] = useState(false);
  const [open,setOpen] = useState(false);
  const [body,setBody] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const staff = Boolean(organizationId);
  const vacancy = app.opportunity;
  async function send(command) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await api.jobContact(app.id,organizationId,command);
      setContact(next);
      setBody("");
    } catch (e) {
      if ([401,403,404].includes(e.status)) setContact(null);
      setError(e.message);
    } finally { setBusy(false); }
  }
  if (!contact) return <p role="status">{error || "Contact is unavailable for this application."}</p>;
  if (contact.stopped) return <p>Contact stopped for this application.</p>;
  if (contact.legacy && !staff) return <section>
    <h3>Enable contact for this application</h3>
    <ContactFields value={fields} disabled={busy} change={v=>{setFields(v);setConsent(false);}}/>
    <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
      Share these details and allow messages from authorized {vacancy.organization.name} staff for this vacancy.</label>
    <button type="button" disabled={busy || !consent} onClick={()=>send({action:"ENABLE",contact:fields,consent})}>Enable contact</button>
    {error && <p role="alert">{error}</p>}
  </section>;
  const messages = contact.messages || [];
  return <section className="bw-op-surface" style={{overflowWrap:"anywhere"}}>
    <h3>Application contact</h3>
    <p>{contact.name} · {contact.email}{contact.phone && " · " + contact.phone}</p>
    {contact.preferred && <p>Preferred contact method: {contact.preferred}</p>}
    <h4>BrightWay messages · {vacancy.title} · {vacancy.organization.name}</h4>
    <p>Only the applicant and authorized vacancy reviewers can read this conversation. Refresh to check for replies.</p>
    {messages.length===100 && <p>Showing the latest 100 messages.</p>}
    {messages.map(m=><article key={m.id}><strong>{m.employer ? vacancy.organization.name : contact.name}</strong>
      <small> · {new Date(m.createdAt).toLocaleString()}</small><p style={{whiteSpace:"pre-wrap"}}>{m.body}</p></article>)}
    {!open && (staff || messages.length>0) && <button type="button" className="bw-op-primary" onClick={()=>setOpen(true)}>
      {staff ? "Message applicant" : "Reply to employer"}</button>}
    {open && <><label>Application message<textarea maxLength={2000} rows={4} value={body} disabled={busy} onChange={e=>setBody(e.target.value)}/></label>
      <button type="button" disabled={busy || !body.trim()} onClick={()=>send({action:"SEND",body})}>Send message</button></>}
    {error && <p role="alert">{error}</p>}
    {!staff && <><p>Stopping contact permanently hides these details and ends messaging. It cannot recall information already seen.</p>
      <button type="button" disabled={busy} onClick={()=>{if(window.confirm("Stop contact permanently for this application?")) void send({action:"STOP"});}}>Stop contact</button></>}
    <p><Link to="/help/reports" state={{reportedOpportunity:{id:vacancy.id,title:vacancy.title}}}>Report a concern</Link></p>
  </section>;
}
