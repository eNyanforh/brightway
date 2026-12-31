import { useEffect, useRef, useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";
import { jobLabels, jobRoles } from "../../../../shared/job-pipeline.mjs";
import "./recruitment.css";

export default function RecruitmentBoard({ organizationId, onReview, blocked, selected, setSelected }) {
  const [jobs, setJobs] = useState(null), [board, setBoard] = useState(null);
  const [rows, setRows] = useState(null), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const request = useRef(null);
  const { id, name, jobStage } = selected;
  const disabled = blocked || busy;
  useEffect(() => {
    const c = new AbortController();
    request.current = c;
    async function load() {
      setBusy(true); setError(""); setNotice(""); setRows(null); setBoard(null);
      try {
        if (!id) {
          const data = await api.vacancies(organizationId, null, c.signal);
          if (!c.signal.aborted) setJobs(data);
        } else {
          const data = await api.recruitmentBoard(organizationId, id, c.signal);
          const results = await api.reviews(organizationId, { opportunityId: id, name, jobStage }, c.signal);
          if (!c.signal.aborted) { setBoard(data); setRows(results); }
        }
      } catch (e) { if (!c.signal.aborted) { setJobs(null); setError(e.message); } }
      finally { if (!c.signal.aborted) setBusy(false); }
    }
    void load();
    return () => { c.abort(); request.current?.abort(); };
  }, [organizationId, id, name, jobStage, retry]);
  async function run(work, save) {
    if (disabled) return;
    const c = new AbortController(); request.current = c;
    setBusy(true); setNotice(""); setError("");
    try { const data = await work(c.signal); if (!c.signal.aborted) save(data); }
    catch (e) {
      if (!c.signal.aborted) {
        setError(e.message);
        if ([401, 403, 404, 409].includes(e.status)) { setJobs(null); setBoard(null); setRows(null); }
      }
    } finally { if (!c.signal.aborted) setBusy(false); }
  }
  const more = () => run(signal => id ? api.reviews(organizationId, { opportunityId: id, name, jobStage, cursor: rows.nextCursor }, signal)
    : api.vacancies(organizationId, jobs.nextCursor, signal), result => (id ? setRows : setJobs)(old => ({ ...result, items: [...old.items, ...result.items] })));
  const current = board?.id === id && board;
  return <section className="bw-op-surface bw-hiring" aria-busy={busy}>
    <div className="bw-hiring-line"><h3>{board?.title || "Recruitment"}</h3>
      {id && <button className="bw-op-text-button" disabled={disabled} onClick={() => setSelected({})}>All vacancies</button>}
      <button className="bw-op-secondary" disabled={disabled} onClick={() => setRetry(r => r + 1)}>Refresh</button>
    </div>
    {busy && <p role="status">Loading recruitment…</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!id && jobs && <div className="bw-op-review-list">
      {!jobs.items.length && <p>No published vacancies are available to you.</p>}
      {jobs.items.map(j => <button className="bw-op-application-row" key={j.id} disabled={disabled} onClick={() => setSelected({ id: j.id })}>
        <strong>{j.title}</strong><span>{j.status.toLowerCase()}</span></button>)}
    </div>}
    {current && rows && <>
      <VacancySummary board={board} />
      <details><summary>Recruitment team and capacity</summary>
        <Team key={board.id + board.version} board={board} disabled={disabled} save={body =>
          run(signal => api.saveJobTeam(organizationId, id, body, signal), data => { setBoard(data); setNotice("Recruitment team saved."); })} />
      </details>
      <div className="bw-hiring-stages">{Object.entries(jobLabels).map(([value, label]) =>
        <button key={value} disabled={disabled} aria-pressed={jobStage === value} onClick={() => setSelected({ ...selected, jobStage: value === jobStage ? "" : value })}>
          <strong>{board.counts[value] || 0}</strong>{label}</button>)}</div>
      <form className="bw-hiring-line" onSubmit={e => { e.preventDefault(); setSelected({ ...selected, name: new FormData(e.currentTarget).get("name").trim() }); }}>
        <label>Applicant name<input key={id + (name || "")} name="name" maxLength={80} defaultValue={name || ""} /></label>
        <button disabled={disabled} className="bw-op-primary">Search</button>
        <button type="button" disabled={disabled} className="bw-op-secondary" onClick={e => { e.currentTarget.form.reset(); setSelected({ id }); }}>Clear filters</button>
      </form>
      <div className="bw-op-review-list">
        {!rows.items.length && <p>No applications match these filters.</p>}
        {rows.items.map(row => <button key={row.id} className="bw-op-application-row" disabled={disabled} onClick={() => onReview(row.id)}>
          <div><strong>{row.profileSnapshot?.name || "Applicant"}</strong><p>{row.profileSnapshot?.headline}</p></div>
          <span>{jobLabels[row.jobStage]}</span></button>)}
      </div>
    </>}
    {(id ? rows : jobs)?.nextCursor && <button className="bw-op-secondary" disabled={disabled} onClick={more}>Load more</button>}
  </section>;
}

function VacancySummary({ board: { capacity, used, counts } }) {
  const hired = counts.HIRED || 0;
  const applications = Object.values(counts).reduce((total, count) => total + count, 0);
  return <div className="bw-hiring-line" role="group" aria-label="Vacancy utilization">
    <strong>{capacity == null ? "Capacity not set" : capacity + (capacity === 1 ? " place" : " places")}</strong>
    <span>{used - hired} held for candidates</span>
    <span>{hired} hired</span>
    {capacity != null && <span>{Math.max(0, capacity - used)} remaining</span>}
    {capacity > 0 && hired === capacity && <strong>All positions filled</strong>}
    <span>{applications} {applications === 1 ? "application" : "applications"}</span>
  </div>;
}

function Team({ board, disabled, save }) {
  if (!board.canManage) return <ul>{board.team.map(m => <li key={m.id}>{m.name} · {jobRoles[m.role]}</li>)}</ul>;
  return <form onSubmit={e => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const assignments = board.team.map(m => ({ membershipId: m.id, role: data.get(m.id) })).filter(a => a.role);
    if (window.confirm("Save this team and apply the access changes immediately?"))
      save({ expectedVersion: board.version, assignments, ...(data.get("capacity") ? { capacity: Number(data.get("capacity")) } : {}) });
  }}>
    {board.capacity == null && <label>Number of vacancies (fixed once saved)<input name="capacity" type="number" min={Math.max(1, board.used)} max="1000000" /></label>}
    <p>Primary administrators retain oversight. Interviewers see assigned interviews and offer approvers see pending or approved offers under Interviews and employment offers. Neither role grants access to the application queue.</p>
    {!board.team.length && <p>Grant staff application review permission to make them eligible for assignment.</p>}
    {board.team.map(m => <label key={m.id}>{m.name} (@{m.username})<select name={m.id} defaultValue={m.role} disabled={disabled}>
      <option value="">No assignment</option>{Object.entries(jobRoles).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>)}
    <button disabled={disabled} className="bw-op-primary">Save recruitment team</button>
  </form>;
}
