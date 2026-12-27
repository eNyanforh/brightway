import AggregateExport from "./AggregateExport";
import { awardLabels } from "./award-labels";
import { useCallback, useEffect, useRef, useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";
import { APPLICATION_STATUSES } from "../../../../shared/opportunities.mjs";

const analyticsLabels = { interviewed: "Invitations", assessed: "Interviews scored", average: "Mean interview score", waiting: "Waitlisted", pending: "Offers pending", accepted: "Awaiting confirmation", declined: "Declines including withdrawals", confirmed: "Confirmed awards" };
function metrics(row) {
  if (!row) return null;
  const values = {};
  for (const [status, label] of Object.entries(APPLICATION_STATUSES))
    if (status !== "DRAFT") values[label] = row.counts[status] || 0;
  values["Remaining awards"] = row.awardsAvailable == null ? "—" :
    Math.max(0, row.awardsAvailable - (row.counts.SELECTED || 0));
  for (const [field, label] of Object.entries(analyticsLabels))
    values[label] = row.analytics?.[field] ?? (field === "average" ? "—" : 0);
  return values;
}

export default function ScholarshipDashboard({ organizationId, disabled, onReview }) {
  const [page, setPage] = useState(null), [selected, setSelected] = useState(""), [ranking, setRanking] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const cursors = useRef(new Map());
  const [stage, setStage] = useState("");
  const request = useRef(null), lock = useRef(false);
  const load = useCallback(async (id, cursor, offset, filter) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    const c = new AbortController(); request.current = c;
    try {
      if (id) {
        const data = await api.scholarshipRanking(organizationId, id, offset, c.signal, filter);
        if (!c.signal.aborted) setRanking(old => offset && old ? { ...data, items: [...old.items, ...data.items] } : data);
      } else {
        const data = await api.scholarships(organizationId, cursor, c.signal);
        if (!c.signal.aborted) for (const row of data.items) cursors.current.set(row.id, cursor);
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
    {page && <><label>Scholarship<select value={selected} disabled={blocked} onChange={e => { setSelected(e.target.value); setRanking(null); setStage(""); if (e.target.value) void load(e.target.value); }}><option value="">Choose a scholarship</option>{page.items.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      {page.nextCursor && <button type="button" className="bw-op-secondary" disabled={blocked} onClick={() => void load(null, page.nextCursor)}>More scholarships</button>}
      {!page.items.length && <p>No published scholarships yet.</p>}</>}
    {scholarship && <><div className="bw-scholarship-stats">{Object.entries(APPLICATION_STATUSES).filter(([status]) => status !== "DRAFT").map(([status, name]) => <div key={status}><strong>{scholarship.counts[status] || 0}</strong><span>{name}</span></div>)}<div><strong>{scholarship.awardsAvailable == null ? "Not set" : Math.max(0, scholarship.awardsAvailable - (scholarship.counts.SELECTED || 0))}</strong><span>Remaining awards</span></div></div>
      {scholarship.analytics && <div className="bw-scholarship-stats">{Object.entries(analyticsLabels).map(([field, label]) => <div key={field}><strong>{scholarship.analytics[field] ?? "—"}</strong><span>{label}</span></div>)}</div>}
      <AggregateExport key={selected} filename="scholarship.csv" disabled={blocked || Boolean(error)}
        read={async signal => {
          const fresh = await api.scholarships(organizationId, cursors.current.get(selected), signal);
          return metrics(fresh.items.find(row => row.id === selected));
        }} />
      <label>Filter by award stage<select disabled={blocked} value={stage} onChange={e => {
        setStage(e.target.value); setRanking(null); void load(selected, null, 0, e.target.value);
      }}><option value="">All applications</option><option value="WAITLISTED">Waitlist</option><option value="OFFERED">Offer pending</option><option value="ACCEPTED">Awaiting confirmation</option><option value="CONFIRMED">Confirmed</option><option value="DECLINED">Declined</option></select></label>
      {ranking && <><h4>Application ranking{stage ? " within this stage" : ""}</h4><p>Only applicants with complete eligible and recommended assessments receive a rank. Equal scores are ordered by submission time.</p>
        {!ranking.items.length && <p>No matching applications.</p>}
        <div className="bw-scholarship-table"><table><thead><tr><th>Rank</th><th>Applicant</th><th>Status</th><th>Reviews</th><th>Score</th><th>Interview</th><th>Action</th></tr></thead><tbody>{ranking.items.map(row => <tr key={row.id}><td>{row.rank ?? "—"}</td><td>{row.name || "Applicant"}</td><td>{awardLabels[row.awardStage] || APPLICATION_STATUSES[row.status]}</td><td>{row.completed}/{row.assigned}</td><td>{row.score ?? "—"}</td><td>{row.interviewScore ?? "—"}</td><td><button className="bw-op-text-button" type="button" disabled={blocked} onClick={() => onReview(row.id)}>Open application</button></td></tr>)}</tbody></table></div>
        {ranking.nextOffset != null && <button className="bw-op-secondary" type="button" disabled={blocked} onClick={() => void load(selected, null, ranking.nextOffset, stage)}>More applicants</button>}</>}
    </>}
  </section>;
}
