import { useCallback, useEffect, useRef, useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";
import { APPLICATION_STATUSES } from "../../../../shared/opportunities.mjs";

export default function ScholarshipDashboard({ organizationId, disabled, onReview }) {
  const [page, setPage] = useState(null), [selected, setSelected] = useState(""), [ranking, setRanking] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const request = useRef(null), lock = useRef(false);
  const load = useCallback(async (id, cursor, offset) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    const c = new AbortController(); request.current = c;
    try {
      if (id) {
        const data = await api.scholarshipRanking(organizationId, id, offset, c.signal);
        if (!c.signal.aborted) setRanking(old => offset && old ? { ...data, items: [...old.items, ...data.items] } : data);
      } else {
        const data = await api.scholarships(organizationId, cursor, c.signal);
        if (!c.signal.aborted) setPage(old => cursor && old ? { ...data, items: [...old.items, ...data.items] } : data);
      }
    } catch (e) { if (!c.signal.aborted) { setError(e.message); setRanking(null); if ([401, 403, 404].includes(e.status)) setPage(null); } }
    finally { lock.current = false; if (!c.signal.aborted) setBusy(false); }
  }, [organizationId]);
  useEffect(() => { let active = true; queueMicrotask(() => { if (active) void load(); }); return () => { active = false; request.current?.abort(); }; }, [load]);
  const scholarship = page?.items.find(item => item.id === selected);
  const blocked = disabled || busy;
  return <section className="bw-op-surface">
    <h3>Scholarship selection dashboard</h3>
    <p>Review progress, assess the eligible shortlist and track available awards. Rankings are advisory; decisions require authorized review.</p>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Loading scholarship selection…</p>}
    <button type="button" className="bw-op-secondary" disabled={blocked} onClick={() => { setSelected(""); setRanking(null); void load(); }}>Refresh dashboard</button>
    {page && <><label>Scholarship<select value={selected} disabled={blocked} onChange={e => { setSelected(e.target.value); setRanking(null); if (e.target.value) void load(e.target.value); }}><option value="">Choose a scholarship</option>{page.items.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      {page.nextCursor && <button type="button" className="bw-op-secondary" disabled={blocked} onClick={() => void load(null, page.nextCursor)}>More scholarships</button>}
      {!page.items.length && <p>No published scholarships yet.</p>}</>}
    {scholarship && <><div className="bw-scholarship-stats">{Object.entries(APPLICATION_STATUSES).filter(([status]) => status !== "DRAFT").map(([status, name]) => <div key={status}><strong>{scholarship.counts[status] || 0}</strong><span>{name}</span></div>)}<div><strong>{scholarship.awardsAvailable == null ? "Not set" : Math.max(0, scholarship.awardsAvailable - (scholarship.awardCounts ? ["OFFERED", "ACCEPTED", "COMPLETED"].reduce((n, status) => n + (scholarship.awardCounts[status] || 0), 0) : scholarship.counts.SELECTED || 0))}</strong><span>Remaining awards</span></div></div>
      {scholarship.awardCounts && <div className="bw-scholarship-stats">{["OFFERED", "ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED", "COMPLETED"].map(status => <div key={status}><strong>{scholarship.awardCounts[status] || 0}</strong><span>Award {status.toLowerCase()}</span></div>)}</div>}
      {ranking && <><h4>Application ranking</h4><p>Only applicants with complete eligible and recommended assessments receive a rank. Equal scores are ordered by submission time.</p>
        {!ranking.items.length && <p>No submitted applications.</p>}
        <div className="bw-scholarship-table"><table><thead><tr><th>Rank</th><th>Applicant</th><th>Status</th><th>Reviews</th><th>Interview</th><th>Award</th><th>Score</th><th>Action</th></tr></thead><tbody>{ranking.items.map(row => <tr key={row.id}><td>{row.rank ?? "—"}</td><td>{row.name || "Applicant"}</td><td>{APPLICATION_STATUSES[row.status]}</td><td>{row.completed}/{row.assigned}</td><td>{row.interviewStatus?.replaceAll("_", " ").toLowerCase() || "—"}</td><td>{row.awardStatus?.toLowerCase() || "—"}</td><td>{row.score ?? "—"}</td><td><button className="bw-op-text-button" type="button" disabled={blocked} onClick={() => onReview(row.id)}>Open application</button></td></tr>)}</tbody></table></div>
        {ranking.nextOffset != null && <button className="bw-op-secondary" type="button" disabled={blocked} onClick={() => void load(selected, null, ranking.nextOffset)}>More applicants</button>}</>}
    </>}
  </section>;
}
