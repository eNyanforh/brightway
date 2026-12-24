import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { opportunitiesApi as api } from "../api/opportunities";
import { useAuth } from "../auth/useAuth";
import "../components/opportunities/opportunities.css";

export default function ScholarshipReferencesPage() {
  const { account } = useAuth();
  return <References key={account.id} />;
}
function References() {
  const [page, setPage] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const controller = useRef(null), lock = useRef(false);
  const load = useCallback(async cursor => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    const c = new AbortController(); controller.current = c;
    try { const result = await api.scholarshipReferences(cursor, c.signal); if (!c.signal.aborted) setPage(old => cursor && old ? { ...result, items: [...old.items, ...result.items] } : result); }
    catch (e) { if (!c.signal.aborted) { setError(e.message); if ([401, 403, 404].includes(e.status)) setPage(null); } }
    finally { lock.current = false; if (!c.signal.aborted) setBusy(false); }
  }, []);
  useEffect(() => { let active = true; queueMicrotask(() => { if (active) void load(); }); return () => { active = false; controller.current?.abort(); }; }, [load]);
  async function respond(id, body) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    const c = new AbortController(); controller.current = c;
    try { const result = await api.scholarshipReferenceResponse(id, body, c.signal); if (!c.signal.aborted) setPage(old => ({ ...old, items: old.items.map(row => row.id === id ? result : row) })); }
    catch (e) { if (!c.signal.aborted) { setError(e.message); if ([401, 403, 404].includes(e.status)) setPage(null); } }
    finally { lock.current = false; if (!c.signal.aborted) setBusy(false); }
  }
  return <section className="bw-op-page bw-op-detail" aria-busy={busy}>
    <Link className="bw-op-back" to="/opportunities">← Opportunities</Link>
    <header className="bw-op-surface"><h1>Scholarship reference requests</h1><p>Respond only to people you know. The applicant can see the request status, but your statement is shared only with authorized reviewers.</p></header>
    {error && <div className="bw-op-feedback" role="alert"><p>{error}</p><button type="button" disabled={busy} onClick={() => void load()}>Reload requests</button></div>}
    {busy && <p role="status">Updating reference requests…</p>}
    {page?.items.length === 0 && <div className="bw-op-empty"><h2>No reference requests</h2><p>Invitations from scholarship applicants will appear here.</p></div>}
    {page?.items.map(row => <ReferenceCard key={row.id + ":" + row.version} row={row} disabled={busy || Boolean(error)} respond={body => void respond(row.id, body)} />)}
    {page?.nextCursor && <button className="bw-op-secondary" disabled={busy} type="button" onClick={() => void load(page.nextCursor)}>More requests</button>}
  </section>;
}
function ReferenceCard({ row, disabled, respond }) {
  const [relationship, setRelationship] = useState(""), [statement, setStatement] = useState(""), [consent, setConsent] = useState(false);
  return <article className="bw-op-surface"><div className="bw-op-section-title"><h2>{row.applicantName}</h2><span className="bw-op-status">{row.status.toLowerCase()}</span></div>
    <p>{row.scholarshipTitle} · {row.organizationName}</p><p>Respond by {new Date(row.expiresAt).toLocaleString("en-GB")}</p>
    {row.canRespond && <form className="bw-scholarship-check" onSubmit={e => { e.preventDefault(); respond({ expectedVersion: row.version, response: "SUBMITTED", consent, relationship, statement }); }}>
      <label>How do you know the applicant?<input required maxLength={150} disabled={disabled} value={relationship} onChange={e => setRelationship(e.target.value)} /></label>
      <label>Confidential reference statement<textarea required minLength={20} maxLength={4000} rows={6} disabled={disabled} value={statement} onChange={e => setStatement(e.target.value)} /></label>
      <label className="bw-op-checkbox"><input type="checkbox" required checked={consent} disabled={disabled} onChange={e => setConsent(e.target.checked)} /> I agree to share this reference with the reviewing organization.</label>
      <div className="bw-op-actions"><button className="bw-op-primary" type="submit" disabled={disabled || !consent || statement.trim().length < 20 || !relationship.trim()}>Submit confidential reference</button><button className="bw-op-secondary" type="button" disabled={disabled} onClick={() => respond({ expectedVersion: row.version, response: "DECLINED" })}>Decline request</button></div>
    </form>}
    {row.status === "SUBMITTED" && <><p>Relationship: {row.relationship}</p><p>{row.statement}</p></>}
  </article>;
}
