import InstitutionalFinance from "../billing/InstitutionalFinance";
import { subscribeFocus } from "../../auth/focus-refresh";
import { tvetApi } from "../../api/tvet";
import TvetReport from "../tvet/TvetReport";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { schoolApi as api } from "../../api/grade-school";
import AcademicReport from "./AcademicReport";
import "./grade-school.css";
export default function MyCampus({ guardians = false, campusId = null }) {
  const [page, setPage] = useState(null), [report, setReport] = useState(null), [error, setError] = useState(null), [busy, setBusy] = useState(false), [revision, setRevision] = useState(0);
  const lock = useRef(false), life = useRef(null);
  const deciding = useRef(false);
  useEffect(() => subscribeFocus(() => {
    setReport(null);
    setPage(null);
    setError(null);
    // A relationship decision must finish once. Its completion reloads access.
    if (deciding.current) return;
    life.current?.abort();
    lock.current = false;
    setBusy(false);
    setRevision(v => v + 1);
  }), []);
  useEffect(() => { const c = new AbortController(); life.current = c;
    (guardians ? api.guardians(c.signal) : api.myCampus(c.signal)).then(data => { if (!c.signal.aborted) { setPage({ guardians, data }); setError(null); } }).catch(e => { if (!c.signal.aborted) { setPage(null); setReport(null); setError(e); } });
    return () => c.abort();
  }, [guardians, revision, campusId]);
  const data = page?.guardians === guardians ? page.data : null;
  const items = guardians || !campusId ? data?.items : data?.items.filter(row => row.campusId === campusId);
  async function readReport(id, engine) {
    if (lock.current) return; lock.current = true; setBusy(true); const c = life.current; setError(null); setReport(null);
    try { const result = await (engine === "TVET" ? (guardians ? tvetApi.supporterReport(id, c.signal) : tvetApi.myReport(id, c.signal)) : (guardians ? api.guardianReport(id, c.signal) : api.myReport(id, c.signal))); if (!c.signal.aborted) setReport(result); }
    catch (e) { if (!c.signal.aborted) { setError(e); if ([401, 403, 404].includes(e.status)) setPage(null); } }
    finally { if (!c.signal.aborted) { lock.current = false; setBusy(false); } }
  }
  async function decision(row, value) {
    if (lock.current) return; lock.current = true; setBusy(true); const c = life.current; setError(null);
    deciding.current = true;
    try { await (row.engine === "TVET" ? tvetApi.supporterDecision(row.id, { expectedVersion: row.version, decision: value }) : api.guardianDecision(row.id, { expectedVersion: row.version, decision: value })); if (!c.signal.aborted) { setReport(null); setRevision(v => v + 1); } }
    catch (e) { if (!c.signal.aborted) { setError(e); if ([401, 403, 404].includes(e.status)) { setPage(null); setReport(null); } } }
    finally { deciding.current = false; lock.current = false; if (!c.signal.aborted) setBusy(false); }
  }
  if (report) return <div className="bw-school-root bw-school-personal bw-school-open-campus">
    {report.engine === "TVET" ? <TvetReport data={report} onClose={() => setReport(null)} /> : <AcademicReport data={report} onClose={() => setReport(null)} />}
  </div>;
  return <div className="bw-school-root bw-school-personal"><header className="bw-school-heading"><div><p className="bw-school-eyebrow">{guardians ? "PARENTS, GUARDIANS & SPONSORS" : "LEARNING / MY CAMPUS"}</p><h2>{guardians ? "Guardian access" : "My Campus"}</h2><p>{guardians ? "Confirm your school's request to view authorized student records." : "Your school or training timetable, finalized results, attendance and certificates."}</p></div></header>
    {error && <div role="alert" className="bw-school-feedback bw-school-error"><p>{error.message}</p><button disabled={busy} type="button" onClick={() => setRevision(v => v + 1)}>Retry Campus</button></div>}
    {!data && !error && <p role="status">Loading your Campus access…</p>}
    {items?.length === 0 && <div className="bw-school-empty"><h3>{guardians ? "No guardian requests" : "No student or learner Campus registrations"}</h3><p>{guardians ? "Your school must authorize a relationship before you can confirm access." : "School administrators register students for each academic period. Teachers use their organization workspace."}</p><Link to="/learning">Discover programs</Link></div>}
    {!guardians && campusId && <Link to="/learning?view=campus">All my campuses</Link>}
    <div className="bw-school-campus-list">{items?.map(row => <article key={row.id} className="bw-school-campus-item"><p className="bw-school-eyebrow">{guardians ? row.relationship : row.year}</p><h3>{row.schoolName}</h3><span className={"bw-school-state bw-school-state-" + row.status.toLowerCase()}>{row.status.replaceAll("_", " ")}</span>
      {row.campusId && (guardians ? row.status === "CONFIRMED" && row.relationship?.toUpperCase() === "SPONSOR" : ["ACTIVE", "COMPLETED"].includes(row.status) && row.studentStatus === "ACTIVE" && row.available !== false) && <InstitutionalFinance campusId={row.campusId} engine={row.engine} linkId={guardians ? row.id : undefined} />}
      {guardians ? <><p>{row.student.fullName}</p>{row.status === "PENDING" ? <><p>{row.relationship?.toUpperCase() === "SPONSOR" ? "Confirm only if you are the authorized sponsor. Financial records require separate consent. Academic records are private." : "Confirm this relationship only if you are the authorized parent or guardian."}</p><div className="bw-school-actions"><button className="bw-school-primary" disabled={busy} type="button" onClick={() => void decision(row, "CONFIRM")}>{row.relationship?.toUpperCase() === "SPONSOR" ? "Confirm sponsor relationship" : row.engine === "TVET" ? "Confirm learner relationship" : "Confirm guardian relationship"}</button><button disabled={busy} type="button" onClick={() => void decision(row, "REVOKE")}>Decline request</button></div></> : <><div className="bw-school-actions">{row.relationship?.toUpperCase() !== "SPONSOR" && row.registrations.filter(r => ["ACTIVE", "COMPLETED"].includes(r.status)).map(r => <button key={r.id} type="button" disabled={busy} onClick={() => void readReport(r.id, row.engine)}>View {r.period} {row.engine === "TVET" ? "learner record" : "student report"}</button>)}</div><button type="button" disabled={busy} onClick={() => void decision(row, "REVOKE")}>{row.relationship?.toUpperCase() === "SPONSOR" ? "Revoke my sponsor relationship" : row.engine === "TVET" ? "Revoke my learner relationship" : "Revoke my guardian access"}</button></>}</> : <><p>{row.period} · {row.section}</p>{row.billing?.balanceCents > 0 && row.billing.noticeAt && <p role="status">{row.billing.restricted ? "Campus access is restricted because your school has an unpaid BrightWay registration fee. Contact school administration." : `Your school has an unpaid BrightWay registration fee. Contact school administration before ${new Date(row.billing.enforceAt).toLocaleDateString("en", { timeZone: "UTC" })}.`}</p>}{row.status === "PRE_REGISTERED" ? campusId
        ? <div className="bw-school-wait-overlay"><section role="dialog" aria-modal="true" aria-labelledby="campus-wait-title" className="bw-school-wait-dialog" tabIndex={-1} autoFocus>
            <div className="bw-school-wait-symbol" aria-hidden="true">✓</div><p className="bw-school-eyebrow">REGISTRATION CONFIRMED</p><h3 id="campus-wait-title">{row.schoolName}</h3><p>{row.message}</p><Link className="bw-school-wait-exit" to="/explore">Come Later</Link>
          </section></div>
        : <><p>{row.message}</p><Link to="/explore">Come Later</Link></> : ["ACTIVE", "COMPLETED"].includes(row.status) && row.studentStatus === "ACTIVE" && row.available !== false && !row.billing?.restricted ? <button className="bw-school-primary" type="button" disabled={busy} onClick={() => void readReport(row.id, row.engine)}>Open my Campus</button> : <p>Campus access is unavailable for this registration. Contact the school administration.</p>}</>}
    </article>)}</div>
    
  </div>;
}
