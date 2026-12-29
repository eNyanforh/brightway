import AggregateExport from "./AggregateExport";
import { useEffect, useRef, useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";
import { terms, actions } from "../../../../shared/hiring.mjs";
import { jobStageLabel } from "../../../../shared/job-pipeline.mjs";

import "./recruitment.css";

const button = "bw-op-secondary";
const defaultRubric = [
  "Technical competency",
  "Experience",
  "Communication",
  "Job competencies",
  "Practical exercise",
].map((label) => ({ label, weight: 20 }));
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const local = (t) => new Date(t).toLocaleString();
function Schedule({ row, defaultCriteria }) {
  const prior = row.rounds.at(-1);
  const [rubric, set] = useState(prior?.rubric || defaultCriteria || defaultRubric);
  return (
    <>
      <label>
        Local interview time
        <input type="datetime-local" name="local" required />
      </label>
      <label>
        IANA time zone
        <input name="zone" list="bw-zones" required defaultValue={prior?.zone || zone} />
      </label>
      <datalist id="bw-zones">
        {Intl.supportedValuesOf?.("timeZone").map((z) => (
          <option key={z}>{z}</option>
        ))}
      </datalist>
      <label>
        Minutes
        <input name="minutes" type="number" min="5" max="480" defaultValue="45" required />
      </label>
      <label>
        Format
        <select name="mode" defaultValue={prior?.mode}>
          {["Video", "Phone", "In person"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        HTTPS link, phone or venue
        <input name="location" defaultValue={prior?.location} required />
      </label>
      <label>
        Instructions and preparation materials
        <textarea name="instructions" defaultValue={prior?.instructions} />
      </label>
      <label>
        Remind minutes before (0 disables)
        <input name="reminder" type="number" min="0" max="10080" defaultValue="60" />
      </label>
      <fieldset>
        <legend>Interview panel</legend>
        {!row.panel.length && (
          <p>Assign an interviewer, hiring manager or recruiter in Job recruitment first.</p>
        )}
        {row.panel.map((p) => (
          <label key={p.id}>
            <input type="checkbox" name="panel" value={p.id} defaultChecked={prior?.panel.includes(p.id)} />
            {p.name}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Scoring rubric · total 100%</legend>
        {rubric.map((item, i) => (
          <div key={i} className="bw-hiring-line">
            <label>
              Criterion {i + 1}
              <input name="label" defaultValue={item.label} required />
            </label>
            <label>
              Weight %
              <input name="weight" type="number" min="1" max="100" defaultValue={item.weight} required />
            </label>
          </div>
        ))}
        <button
          type="button"
          className={button}
          disabled={rubric.length >= 15}
          onClick={() => set([...rubric, { label: "", weight: 1 }])}
        >
          Add criterion
        </button>
        <button
          type="button"
          className={button}
          disabled={rubric.length === 1}
          onClick={() => set(rubric.slice(0, -1))}
        >
          Remove last
        </button>
      </fieldset>
    </>
  );
}
function Offer({ fields }) {
  return (
    <section className="bw-op-surface">
      <h4>Employment offer</h4>
      {Object.entries(terms).map(
        ([k, label]) =>
          fields[k] && (
            <p key={k}>
              <strong>{label}</strong> · {fields[k]}
            </p>
          ),
      )}
      <p>
        An offer is separate from an executed contract. Online acceptance is not a certified digital
        signature.
      </p>
    </section>
  );
}
function Editor({ action, row, submit, templates, defaultCriteria, cancel, busy }) {
  const r = row.rounds.at(-1),
    draft = r?.reviews?.[row.me];
  const [fields, set] = useState(row.offer?.fields || {});
  const note = [
    "REJECT",
    "RETURN",
    "DENY",
    "REVOKE",
    "REQUEST",
    "ASK",
    "REOPEN",
    "SELECT",
    "PROMOTE",
    "APPROVE",
    "RESERVE",
  ].includes(action);
  function send(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      v = Object.fromEntries(form);
    let params = {};
    if (action === "SCHEDULE")
      params = {
        zone: v.zone,
        local: v.local,
        mode: v.mode,
        location: v.location,
        instructions: v.instructions,
        reminder: +v.reminder,
        minutes: +v.minutes,
        panel: form.getAll("panel"),
        rubric: form.getAll("label").map((label, i) => ({ label, weight: +form.getAll("weight")[i] })),
      };
    if (["SAVE", "SUBMIT"].includes(action))
      params = {
        marks: form.getAll("mark").map((v) => (v === "" ? null : Number(v))),
        comments: v.comments,
        recommendation: v.recommendation,
      };
    if (action === "REOPEN") params = { panelist: v.panelist };
    if (action === "HIRE") params = { start: v.start };
    if (action === "DRAFT")
      params = {
        template: v.template,
        fields: {
          ...fields,
          additional: fields.additional || "",
          expires: fields.expires ? fields.expires.slice(0, 16) + ":00.000Z" : "",
        },
        independent: row.role !== "PRIMARY_ADMIN" || form.has("independent"),
      };
    submit(params, v.reason || "");
  }
  return (
    <form onSubmit={send}>
      <h4>{actions[action]}</h4>
      {action === "SCHEDULE" && <Schedule row={row} defaultCriteria={defaultCriteria} />}
      {["SAVE", "SUBMIT"].includes(action) && (
        <>
          {r.rubric.map((item, i) => (
            <label key={i}>
              {item.label} · {item.weight}%
              <input
                required={action === "SUBMIT"}
                type="number"
                name="mark"
                min="0"
                max="100"
                defaultValue={draft?.marks[i] ?? ""}
              />
            </label>
          ))}
          <label>
            Recommendation
            <select name="recommendation" defaultValue={draft?.recommendation}>
              <option>Proceed</option>
              <option>Hold</option>
              <option>Decline</option>
            </select>
          </label>
          <label>
            Private panel comments
            <textarea name="comments" defaultValue={draft?.comments} />
          </label>
        </>
      )}
      {action === "REOPEN" && (
        <label>
          Submitted assessment
          <select required name="panelist">
            {r.panel
              .filter((id) => r.reviews[id]?.final)
              .map((id, i) => (
                <option key={id} value={id}>
                  {row.panel.find((p) => p.id === id)?.name || "Reviewer " + (i + 1)}
                </option>
              ))}
          </select>
        </label>
      )}
      {action === "DRAFT" && (
        <>
          {row.role === "PRIMARY_ADMIN" && (
            <>
              <label>
                Reuse organization terms
                <select
                  defaultValue=""
                  onChange={(e) => set(e.target.value ? templates[+e.target.value].fields : {})}
                >
                  <option value="">Blank</option>
                  {templates.map((t, i) => (
                    <option key={t.name} value={i}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Save new organization template (optional)
                <input name="template" maxLength="80" />
              </label>
              <p>Exclude personal details. Salary, start and expiration are omitted.</p>
            </>
          )}
          {Object.entries(terms).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                maxLength={600}
                type={k === "expires" ? "datetime-local" : k === "start" ? "date" : "text"}
                value={k === "expires" ? fields[k]?.slice(0, 16) || "" : fields[k] || ""}
                onChange={(e) => set({ ...fields, [k]: e.target.value })}
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              name="independent"
              disabled={row.role !== "PRIMARY_ADMIN"}
              defaultChecked={row.role !== "PRIMARY_ADMIN" || (row.offer?.independent ?? true)}
            />
            Require an independent approver
          </label>
          <p>
            Save partial terms as a draft. Complete all fields except additional terms before requesting
            approval.
          </p>
          <Offer fields={fields} />
        </>
      )}
      {action === "HIRE" && (
        <label>
          Confirmed start
          <input type="date" name="start" required defaultValue={row.offer.fields.start} />
        </label>
      )}
      {note && (
        <label>
          {action === "REJECT"
            ? "Reason sent to applicant"
            : action === "REQUEST"
              ? "Proposed alternative and time zone"
              : action === "ASK"
                ? "Message to hiring team"
                : "Decision reason"}
          <textarea name="reason" required maxLength={800} />
        </label>
      )}
      {["ACCEPT", "REFUSE", "HIRE", "CLOSE", "REJECT", "ISSUE", "REVOKE", "DRAFT"].includes(action) && (
        <p>
          Check the details before confirming.{" "}
          {action === "DRAFT" && row.offer?.status === "Issued" && "Saving will withdraw the current offer."}
        </p>
      )}
      <div className="bw-hiring-line">
        <button className="bw-op-primary" disabled={busy}>
          Confirm action
        </button>
        <button type="button" className={button} disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
function Summary({ data, read, disabled, exportKey }) {
  return (
    <details>
      <summary>Recruitment report · filtered applicants</summary>
      <p>
        Dates filter submission cohorts. Available places and completion include all applicants for the
        represented vacancies.
      </p>
      <dl>
        {Object.entries(data).map(([label, value]) => (
          <div className="bw-hiring-line" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <AggregateExport key={exportKey} filename="recruitment.csv" read={read} disabled={disabled} />
    </details>
  );
}
export default function Hiring({ org, id, onChange, target, vacancy }) {
  const [rows, setRows] = useState(null),
    [busy, pending] = useState(false),
    [error, fail] = useState(""),
    [notice, say] = useState("");
  const [job, filter] = useState(vacancy || ""),
    [start, from] = useState(""),
    [end, to] = useState(""),
    [chosen, pick] = useState(""),
    [action, choose] = useState("");
  const [tab, show] = useState("All");
  // Keep the same command identity if a committed response is lost.
  const retry = useRef(null);
  const [result, setResult] = useState({});
  const [applied, setApplied] = useState({});
  useEffect(() => {
    if (!target && !vacancy) return;
    const controller = new AbortController();
    queueMicrotask(async () => {
      if (controller.signal.aborted) return;
      pending(true);
      try {
        const response = await api.hiringList(org, null, { application: target, job: vacancy }, controller.signal);
        if (controller.signal.aborted) return;
        if (target && !response.items.some(item => item.id === target) ||
            vacancy && !response.jobs.some(item => item.id === vacancy))
          throw Error("This assignment is no longer available.");
        setRows(response.items);
        setResult(response);
        pick(target || "");
        setApplied({ job: vacancy });
      } catch (e) {
        if (!controller.signal.aborted) fail(e.message);
      } finally {
        if (!controller.signal.aborted) pending(false);
      }
    });
    return () => controller.abort();
  }, [org, target, vacancy]);
  const list = rows || [];
  const row = org ? list.find((r) => r.id === chosen) : rows?.[0];
  const select = (value) => {
    pick(value);
    choose("");
    fail("");
    say("");
  };
  async function load(params, message, next = {}) {
    if (busy) return;
    pending(true);
    fail("");
    say("");
    try {
      if (params) {
        const command = { expectedVersion: row.version, action, params, message };
        const signature = JSON.stringify([org, row.id, command]);
        if (retry.current?.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
        await api.hiringAction(org, row.id, { ...command, key: retry.current.key });
        retry.current = null;
        say("Action recorded.");
        choose("");
        onChange?.();
      }
      const response = await api.hiringList(org, id, {
        application: target,
        job,
        start,
        end,
        tab,
        page: result.page ?? 1,
        ...next,
      });
      if (org) {
        setResult(response);
        setRows(response.items);
        show(next.tab ?? tab);
        filter(next.job ?? job);
        setApplied({ job: next.job ?? job, start, end });
        if (!params) select(target || "");
        if (target && !response.items.length) fail("This assignment is no longer available.");
      } else setRows(response);
    } catch (e) {
      fail(e.message);
      if ([401, 403, 404].includes(e.status)) setRows(null);
    } finally {
      pending(false);
    }
  }
  return (
    <section className="bw-hiring bw-op-surface">
      <button type="button" className={button} disabled={busy} onClick={() => load()}>
        {rows ? "Refresh hiring workspace" : "Interviews and employment offers"}
      </button>
      {busy && <p role="status">Updating…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {rows && org && !target && (
        <>
          <div className="bw-hiring-line">
            <label>
              Vacancy
              <select
                value={job}
                onChange={(e) => {
                  load(null, null, { job: e.target.value, page: 1 });
                }}
              >
                <option value="">All assigned jobs</option>
                {result.jobs.map(({ id: key, title }) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Submitted from
              <input type="date" value={start} onChange={(e) => from(e.target.value)} />
            </label>
            <label>
              Through
              <input type="date" value={end} onChange={(e) => to(e.target.value)} />
            </label>
          </div>
          <button className={button} disabled={busy} onClick={() => load(null, null, { page: 1 })}>
            Apply dates
          </button>
          {result.summary && (
            <>
              <Summary exportKey={JSON.stringify(applied)} data={result.summary} disabled={busy || Boolean(error) ||
                start !== (applied.start || "") || end !== (applied.end || "")}
                read={async signal => (await api.hiringList(org, null, applied, signal)).summary} />
              <button
                className={button}
                disabled={busy}
                aria-pressed={tab === "Comparison"}
                onClick={() => load(null, null, { page: 1, tab: "Comparison" })}
              >
                Compare assessed candidates
              </button>
              {tab === "Comparison" && (
                <p>Ranked by mean submitted scores. Review criteria before deciding.</p>
              )}
            </>
          )}
          <nav aria-label="Recruitment pages" className="bw-hiring-line">
            <button
              className={button}
              disabled={busy || result.page <= 1}
              onClick={() => load(null, null, { page: result.page - 1 })}
            >
              Previous
            </button>
            <span>Page {result.page}</span>
            <button
              className={button}
              disabled={busy || !result.more}
              onClick={() => load(null, null, { page: result.page + 1 })}
            >
              Next
            </button>
          </nav>
          <div className="bw-hiring-line">
            {["All", "Interviews", "Assessments", "Approvals", "Offers", "Reserve", "Hires"].map((v) => (
              <button
                key={v}
                className={button}
                aria-pressed={tab === v}
                onClick={() => {
                  load(null, null, { tab: v, page: 1 });
                }}
              >
                {v}
              </button>
            ))}
          </div>
          {tab === "Interviews" && <h3>Interview calendar · upcoming first</h3>}
          {!list.length && <p>No matching assignments.</p>}
          <div className="bw-op-review-list">
            {list
              .sort((a, b) =>
                tab === "Interviews"
                  ? Date.parse(a.rounds.at(-1).starts) - Date.parse(b.rounds.at(-1).starts)
                  : 0,
              )
              .map((a) => (
                <button
                  className="bw-op-application-row"
                  key={a.id}
                  aria-pressed={chosen === a.id}
                  disabled={busy}
                  onClick={() => select(a.id)}
                >
                  <strong>
                    {a.name} · {a.title} {tab === "Comparison" && a.average + "/100"}
                  </strong>
                  <span>
                    {tab === "Interviews" && local(a.rounds.at(-1).starts)} {jobStageLabel(a.stage, a.offer?.status)}{" "}
                    {a.reserve && "· Reserve"} {["FINAL_SELECTION", "OFFER_PENDING_APPROVAL"].includes(a.stage) && a.offer?.status}
                  </span>
                </button>
              ))}
          </div>
        </>
      )}
      {row && (
        <>
          <h3>
            {row.name} · {row.title}
          </h3>
          <p>
            {jobStageLabel(row.stage, row.offer?.status)} {row.hire && " · Starts " + row.hire}
          </p>
          {row.rounds.map((r, i) => (
            <section key={r.id}>
              <h4>
                Interview {i + 1} · {r.mode}
              </h4>
              <strong>{r.status}</strong>
              <p>
                {local(r.starts)} ({zone}) · {r.minutes} minutes{r.zone !== zone && " · Scheduled in " + r.zone}
              </p>
              {r.mode === "Video" && ["Invited", "Confirmed", "Requested"].includes(r.status) ? (
                <a target="_blank" rel="noopener noreferrer" href={r.location}>
                  Join interview
                </a>
              ) : (
                <p>{r.location}</p>
              )}
              <p>{r.instructions}</p>
              {r.request && <p>{r.request}</p>}
              {["Invited", "Confirmed", "Requested"].includes(r.status) && (
                <a href={api.hiringFile(org, row.id, r.id, true)}>Download calendar invitation</a>
              )}
              {r.panel && (
                <p>
                  Submitted assessments · {Object.values(r.reviews).filter((a) => a.final).length} of{" "}
                  {r.panel.length}
                </p>
              )}
              {Object.entries(r.reviews || {}).map(([pid, a]) => (
                <p key={pid}>
                  {row.panel?.find((p) => p.id === pid)?.name || "My assessment"} ·{" "}
                  {a.total == null ? "Draft" : a.total + "/100"} · {a.recommendation} · {a.comments}
                </p>
              ))}
            </section>
          ))}
          {row.offer && (
            <>
              <h4>
                Offer v{row.offer.revision} · {row.offer.status}
              </h4>
              <Offer fields={row.offer.fields} />
              <p>
                {row.offer.question} {row.offer.reason}
              </p>
              {row.offer.document && (
                <a href={api.hiringFile(org, row.id, row.offer.document)}>Download PDF offer</a>
              )}
            </>
          )}
          {row.letters?.some((l) => l.document !== row.offer?.document) && (
            <details>
              <summary>Earlier issued letters</summary>
              {row.letters
                .filter((l) => l.document !== row.offer?.document)
                .map((l) => (
                  <p key={l.document}>
                    <a href={api.hiringFile(org, row.id, l.document)}>
                      Offer v{l.revision} · {local(l.issued)}
                    </a>{" "}
                    · Superseded
                  </p>
                ))}
            </details>
          )}
          {row.history?.length > 0 && (
            <details>
              <summary>Decision history</summary>
              {row.history.map((e, i) => (
                <p key={i}>
                  {local(e.when)} · {actions[e.action]} · {e.reason}
                </p>
              ))}
            </details>
          )}
          <div className="bw-hiring-line">
            {row.choices.map((a) => (
              <button disabled={busy} key={a} className={button} onClick={() => choose(a)}>
                {actions[a]}
              </button>
            ))}
          </div>
          {row.choices.includes(action) && (
            <Editor
              key={row.id + action + row.version}
              action={action}
              row={row}
              busy={busy}
              templates={rows[0]?.templates || []}
              defaultCriteria={
                rows.find((t) => t.jobId === row.jobId && t.rounds.length)?.rounds.at(-1)?.rubric
              }
              cancel={() => choose("")}
              submit={load}
            />
          )}
        </>
      )}
    </section>
  );
}
