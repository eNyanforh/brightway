import { useEffect, useState, useRef, useId } from "react";
import { groups } from "../../../../shared/competition.mjs";
import { Link } from "react-router-dom";
import { opportunitiesApi as api } from "../../api/opportunities";
import ChallengeApplicationPosts from "./ChallengeApplicationPosts";
import ApplicationQuestions from "./ApplicationQuestions";
import AggregateExport from "./AggregateExport";
import "./competition.css";
const states = {
  WAITLIST: "Waitlisted",
  DRAFT: "Registration draft",
  PENDING: "Awaiting verification",
  RETURNED: "Corrections requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  DISQUALIFIED: "Disqualified",
  WITHDRAWN: "Withdrawn",
};
const fields = {
  title: "Project title",
  summary: "Summary",
  description: "Description",
  problem: "Problem",
  solution: "Solution",
  objectives: "Objectives",
  impact: "Expected impact",
  method: "Methodology",
  repository: "Repository URL",
  demo: "Project demonstration URL",
  website: "Website URL",
  portfolio: "Portfolio URL",
  video: "Video URL",
  ai: "AI use disclosure (or none)",
  contributors: "Contributors and their roles",
};
const terminal = ["REJECTED", "DISQUALIFIED", "WITHDRAWN"];

export function MyEntries() {
  const [list, set] = useState();
  useEffect(() => {
    const c = new AbortController();
    api
      .myEntries(c.signal)
      .then(set)
      .catch(() => {
        if (!c.signal.aborted) set(null);
      });
    return () => c.abort();
  }, []);
  if (list === null)
    return (
      <p role="alert">
        Challenge entries are unavailable. Reload to try again.
      </p>
    );
  if (!list?.length) return null;
  return (
    <section className="bw-op-surface competition">
      <h2>My challenges</h2>
      {list.map(({ entry: e, state }, i) => (
        <p key={i}>
          <Link to={"/opportunities/" + e.opportunity.id}>
            {e.opportunity.title}
          </Link>{" "}
          · {e.team} {state === "INVITED" ? "Team invitation" : states[e.state]}{" "}
          {e.submitted && " · Project submitted"}
        </p>
      ))}
    </section>
  );
}

export function AssignedChallenge({ id, host }) {
  const [row, set] = useState();
  useEffect(() => {
    const controller = new AbortController();
    api
      .entries(id, host, {}, controller.signal)
      .then((data) => set(data.challenge))
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      });
    return () => controller.abort();
  }, [id, host]);
  if (!row)
    return (
      <p role="status">
        {row === null
          ? "This reviewer assignment is no longer available."
          : "Checking review access…"}
      </p>
    );
  return (
    <section className="bw-op-surface competition">
      <h2>{row.title}</h2>
      <Workspace row={row} host={host} />
    </section>
  );
}
export function Participation({ row, host }) {
  const [open, setOpen] = useState(!host);
  return (
    <section className="bw-op-surface competition">
      {host ? (
        <button
          type="button"
          className="bw-op-secondary"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          Participant management
        </button>
      ) : (
        <h2>Registration and submissions</h2>
      )}
      {open && <Workspace row={row} host={host} />}
    </section>
  );
}
async function sendEntryCommand(id, host, command) {
  const canRetry = !host && ["SAVE", "ENDORSE", "SUBMIT", "REVISE", "RETRACT"].includes(command.action);
  if (!canRetry || !globalThis.crypto?.randomUUID)
    return api.changeEntry(id, host, command);
  const body = { ...command, requestId: globalThis.crypto.randomUUID() };
  try {
    return await api.changeEntry(id, host, body);
  } catch (error) {
    if (error.name === "AbortError" || (error.status && error.status < 500))
      throw error;
    // Only replay the exact same command, once. Never retry a version conflict.
    return api.changeEntry(id, host, body);
  }
}
function Workspace({ row, host }) {
  const [data, set] = useState(),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [status, say] = useState("");
  const [filters, filter] = useState({ page: 1 }),
    [team, name] = useState(""),
    [description, describe] = useState("");
  const [refresh, bump] = useState(0);
  const [progress, uploadProgress] = useState(null);
  const c = row.details.competition;
  useEffect(() => {
    const ctrl = new AbortController();
    api
      .entries(row.id, host, filters, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) {
          set(res);
          fail("");
        }
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          fail(e.message);
          set(null);
        }
      });
    return () => ctrl.abort();
  }, [row.id, host, filters, refresh]);
  function reload() {
    set(undefined);
    bump((v) => v + 1);
  }
  async function run(e, action, values = {}, file) {
    if (busy) return false;
    if (
      !["CREATE", "DECLARE", "SAVE", "UPLOAD", "NOTE"].includes(action) &&
      !window.confirm(
        action.toLowerCase() + " · " + (e.team || row.title) + "?",
      )
    )
      return false;
    lock(true);
    fail("");
    say("");
    try {
      const cmd = {
        expectedVersion: e.version || 0,
        revision: data.revision,
        id: e.id,
        ...values,
      };
      if (file) await api.entryUpload(row.id, cmd, file, uploadProgress);
      else await sendEntryCommand(row.id, host, { ...cmd, action });
      const res = await api.entries(row.id, host, filters);
      set(res);
      say(action === "SAVE" ? "Draft saved." : "Changes saved.");
      return true;
    } catch (err) {
      fail(
        err.message +
          " Check your entry before retrying. Reload discards unsaved edits.",
      );
      if ([401, 403, 404].includes(err.status)) set(null);
      return false;
    } finally {
      uploadProgress(null);
      lock(false);
    }
  }
  const button = (title, onClick, off = false) => (
    <button
      type="button"
      className="bw-op-secondary"
      disabled={busy || off}
      onClick={onClick}
    >
      {title}
    </button>
  );
  const change = (next) => {
    set(undefined);
    filter(
      Object.fromEntries(Object.entries(next).filter(([, v]) => v !== "")),
    );
  };
  const start =
    !host &&
    !data?.locked &&
    !data?.registrationUpcoming &&
    row.status === "PUBLISHED" &&
    filters.page === 1 &&
    !data?.items.some((e) => !e.invited && !terminal.includes(e.state));
  return (
    <>
      {progress !== null && (
        <progress aria-label="Upload progress" value={progress} max={100} />
      )}
      {error && (
        <p role="alert">
          {error} {button("Reload entries", reload)}
        </p>
      )}
      <p role="status">
        {busy ? "Saving…" : data === undefined ? "Loading entries…" : status}
      </p>
      {data && (
        <>
          {data.revision !== row.version ? (
            <p role="alert">Reload this page to review the latest terms.</p>
          ) : (
            <>
              {host && (
                <>
                  <details>
                    <summary>Registration report</summary>
                    <dl>
                      {Object.entries(data.totals).map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <AggregateExport
                      filename="registrations.csv"
                      disabled={busy}
                      read={async (signal) =>
                        (
                          await api.entries(
                            row.id,
                            host,
                            { start: filters.start, end: filters.end },
                            signal,
                          )
                        ).totals
                      }
                    />
                  </details>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      change({
                        page: 1,
                        ...Object.fromEntries(
                          new FormData(event.currentTarget),
                        ),
                      });
                    }}
                  >
                    <p>
                      Reports cover entries created during the selected UTC dates.
                      {data.role !== "COORDINATOR" && " Name and status filter the list only."}
                    </p>
                    <label>
                      Created from
                      <input
                        type="date"
                        name="start"
                        defaultValue={filters.start}
                      />
                    </label>
                    <label>
                      Through
                      <input
                        type="date"
                        name="end"
                        defaultValue={filters.end}
                      />
                    </label>
                    {data.role !== "COORDINATOR" && (
                      <>
                        <label>
                          Team or username
                          <input name="name" defaultValue={filters.name} />
                        </label>
                        <label>
                          Registration status
                          <select name="state" defaultValue={filters.state}>
                            <option value="">All</option>
                            {Object.entries(states).map(([k, v]) => (
                              <option key={k} value={k}>{v}</option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}
                    <button disabled={busy} className="bw-op-secondary">
                      Filter registrations
                    </button>
                  </form>
                </>
              )}
              {data.role === "COORDINATOR"
                ? <p>Coordinator access includes aggregate reports, not individual registrations or private files.</p>
                : !data.items.length && <p>No matching entries.</p>}
              {data.items.map((e) => (
                <Entry
                  key={e.id + ":" + e.round}
                  {...{
                    e,
                    row,
                    run,
                    host,
                    busy,
                    role: data.role,
                    projectWindow: e.projectWindow,
                  }}
                />
              ))}
              {start && (
                <>
                  <p>
                    Drafts reserve one place. When full, your entry joins the
                    waitlist.
                  </p>
                  {c.mode !== "Team" &&
                    button("Register individually", () => run({}, "CREATE"))}
                  {c.mode !== "Individual" && (
                    <details>
                      <summary>Start a team</summary>
                      <label>
                        Team name
                        <input
                          maxLength={90}
                          value={team}
                          onChange={(e) => name(e.target.value)}
                        />
                      </label>
                      <label>
                        Team description
                        <textarea
                          value={description}
                          onChange={(e) => describe(e.target.value)}
                        />
                      </label>
                      {button(
                        "Create team",
                        () => run({}, "CREATE", { team, description }),
                        !team.trim(),
                      )}
                    </details>
                  )}
                </>
              )}
              {!host && data.locked && (
                <p>
                  Registration closed. Existing entries can still submit during
                  their round.
                </p>
              )}
              {filters.page > 1 &&
                button("Previous entries", () =>
                  change({ ...filters, page: filters.page - 1 }),
                )}
              {data.more &&
                button("More entries", () =>
                  change({ ...filters, page: filters.page + 1 }),
                )}
            </>
          )}
        </>
      )}
    </>
  );
}

function Entry({ row, e, run, host, busy, role, projectWindow }) {
  const [username, name] = useState(""),
    [message, say] = useState(""),
    [reason, explain] = useState(""),
    [replacing, selectOutgoing] = useState(""),
    [consent, accept] = useState(false);
  const self = e.members.find((m) => m.declaration);
  const [declaration, declare] = useState({
    statement: "",
    contribution: "",
    answers: {},
    requirements: {},
    ...self?.declaration,
  });
  const [acceptedTerms, setAcceptedTerms] = useState(null);
  const declarationText = row.details.competition.declarations;
  const acceptedDeclaration = acceptedTerms === e.version ? declarationText : undefined;
  const draft = ["DRAFT", "RETURNED", "WAITLIST"].includes(e.state);
  const active = !terminal.includes(e.state);
  const writable = active && row.status === "PUBLISHED";
  const leader = e.leader;
  const act = (label, action, values = {}, off = false) => (
    <button
      type="button"
      className="bw-op-secondary"
      disabled={busy || off || !writable}
      onClick={async () => {
        if (await run(e, action, values)) accept(false);
      }}
    >
      {label}
    </button>
  );
  const upload = (purpose, file) => run(e, "UPLOAD", { purpose }, file);
  const picker = (purpose, label) => (
    <label>
      {label}
      <input
        type="file"
        disabled={busy}
        accept={
          purpose === "logo"
            ? "image/png,image/jpeg,image/webp"
            : "image/png,image/jpeg,image/webp,application/pdf"
        }
        onChange={(ev) => {
          const file = ev.target.files[0];
          if (file) upload(purpose, file);
          ev.target.value = "";
        }}
      />
    </label>
  );
  const confirm = (
    <label>
      <input
        type="checkbox"
        checked={consent}
        onChange={(ev) => accept(ev.target.checked)}
      />{" "}
      I accept the current competition rules and declarations (version{" "}
      {row.version}) and agree to share my responses with authorized reviewers.
    </label>
  );
  const user = (
    <label>
      BrightWay username
      <input value={username} onChange={(ev) => name(ev.target.value)} />
    </label>
  );
  return (
    <article>
      <h3>
        {e.team ||
          e.members.find((m) => m.leader)?.username ||
          "Individual entry"}
      </h3>
      <p>{e.description}</p>
      <strong>{states[e.state]}</strong>
      {e.message && <p>{e.message}</p>}
      {e.state === "APPROVED" && e.round > 1 && (
        <p>Qualified for round {e.round} · {row.details.competition.rounds?.[e.round - 1]?.name}</p>
      )}
      {e.members.map((m) => (
        <div key={m.username}>
          <p>
            @{m.username} {m.leader ? "· Leader" : ""} ·{" "}
            {m.state === "INVITED"
              ? "Invited"
              : m.consent === row.competitionRevision
                ? "Consent recorded"
                : "Declaration pending"}
          </p>
          {leader &&
            draft &&
            !e.locked &&
            !m.leader &&
            (m.state === "INVITED" ? (
              act("Cancel invitation", "CANCEL", { username: m.username })
            ) : (
              <>
                {act("Transfer leadership", "TRANSFER", {
                  username: m.username,
                })}
                {act("Remove member", "REMOVE", { username: m.username })}
              </>
            ))}
          {host && m.declaration && (
            <details>
              <summary>Review declaration</summary>
              <p>Self-declared · {m.declaration.statement}</p>
              {m.profile && (
                <>
                  <p>
                    {m.profile.name} · Self-declared skills ·{" "}
                    {m.profile.skills.join(", ")}
                  </p>
                  {m.profile.credentials.map((cred, index) => (
                    <p key={index}>
                      {cred.title} · {cred.organization} · Verified at
                      declaration by {cred.verifiedBy}
                    </p>
                  ))}
                </>
              )}
              <p>{m.declaration.contribution}</p>
              {Object.entries(m.declaration.requirements || {}).map(
                ([key, value]) => (
                  <p key={key}>
                    {groups.Eligibility[key]} · {value.replace("_", " ")}
                  </p>
                ),
              )}
              <ApplicationQuestions
                questions={row.questions.filter(
                  (q) => q.type !== "FILE_UPLOAD",
                )}
                answers={m.declaration.answers || {}}
                readOnly
              />
            </details>
          )}
        </div>
      ))}
      {e.files?.map((f) => (
        <p key={f.id}>
          <a download href={api.entryFile(row.id, host, f.id)}>
            Download{" "}
            {row.questions.find((q) => q.id === f.purpose)?.label || f.purpose}{" "}
            · {f.owner}
          </a>{" "}
          {!host &&
            self?.username === f.owner &&
            ((draft && f.purpose !== "project") ||
              (!e.submitted && f.purpose === "project")) &&
            act("Remove file", "DETACH", { purpose: f.purpose })}
        </p>
      ))}
      {e.invited ? (
        e.locked && !e.replacementInvite ? (
          <p>Invitation expired.</p>
        ) : (
          <>
            {e.replacementInvite && <p>This is a roster correction. Accepting replaces an existing member and requires fresh eligibility declarations.</p>}
            {confirm}
            {act("Accept invitation", "ACCEPT", { consent }, !consent)}
            {act("Decline invitation", "DECLINE")}
          </>
        )
      ) : host ? (
        <>
          {writable && (
            <>
              <label>
                Decision reason or private note
                <textarea
                  maxLength={500}
                  value={message}
                  onChange={(ev) => say(ev.target.value)}
                />
              </label>
              {role !== "COORDINATOR" &&
                act("Save private note", "NOTE", { message }, !message.trim())}
              {["ADMIN", "MANAGER"].includes(role) && (
                <>
                  {e.locked && e.team && e.state === "RETURNED" && (
                    <details>
                      <summary>Request a member replacement</summary>
                      <label>
                        Member to replace
                        <select value={replacing} onChange={(ev) => selectOutgoing(ev.target.value)}>
                          <option value="">Choose an active member</option>
                          {e.members.filter((m) => m.state === "ACTIVE" && !m.leader)
                            .map((m) => <option key={m.username}>{m.username}</option>)}
                        </select>
                      </label>
                      <label>
                        Incoming member username
                        <input value={username} onChange={(ev) => name(ev.target.value)} />
                      </label>
                      <p>Record the reason above. The roster changes only on acceptance.
                        All active members must then confirm their declarations again.</p>
                      {act("Invite replacement", "REPLACE_MEMBER",
                        { username, replacing, message },
                        !username.trim() || !replacing || !message.trim() ||
                          e.members.some((m) => m.state === "INVITED"))}
                    </details>
                  )}
                  {e.canQualify && (
                    <details>
                      <summary>Record qualification for round {e.round + 1}</summary>
                      <label>
                        Qualification reason visible to participants
                        <textarea
                          maxLength={500}
                          value={reason}
                          onChange={(ev) => explain(ev.target.value)}
                        />
                      </label>
                      <p>The next round starts with a blank project. This cannot be undone.</p>
                      {act("Confirm qualification", "QUALIFY", { message: reason }, !reason.trim())}
                    </details>
                  )}
                  {e.locked && e.team && (
                    <details>
                      <summary>Correct locked team leadership</summary>
                      <label>
                        New leader
                        <select
                          value={username}
                          onChange={(ev) => name(ev.target.value)}
                        >
                          <option value="">Choose an existing member</option>
                          {e.members
                            .filter(
                              (m) =>
                                m.state === "ACTIVE" &&
                                !m.leader &&
                                m.consent === row.competitionRevision,
                            )
                            .map((m) => (
                              <option key={m.username}>{m.username}</option>
                            ))}
                        </select>
                      </label>
                      <p>
                        Record the reason above. Prior roster snapshots stay
                        unchanged.
                      </p>
                      {act(
                        "Confirm leadership correction",
                        "CORRECT_LEADER",
                        { username, message },
                        !username || !message.trim(),
                      )}
                    </details>
                  )}
                  {!e.locked &&
                    e.state === "WAITLIST" &&
                    act("Promote from waitlist", "PROMOTE")}
                  {e.state === "PENDING" && (
                    <>
                      {user}
                      {act(
                        "Assign eligibility reviewer",
                        "ASSIGN",
                        { username },
                        !username,
                      )}
                    </>
                  )}
                  {e.state === "APPROVED" &&
                    act(
                      "Disqualify",
                      "DISQUALIFY",
                      { message },
                      !message.trim() || e.exitOpen === false,
                    )}
                </>
              )}
              {role !== "COORDINATOR" && e.state === "PENDING" && (
                <>
                  {act(
                    "Request corrections",
                    "RETURN",
                    { message },
                    !message.trim(),
                  )}
                  {act(
                    "Approve registration",
                    "APPROVE",
                    { message },
                    !message.trim(),
                  )}
                  {act(
                    "Reject registration",
                    "REJECT",
                    { message },
                    !message.trim(),
                  )}
                </>
              )}
            </>
          )}
        </>
      ) : (
        writable && (
          <>
            {draft &&
              !e.locked &&
              e.team &&
              (leader ? (
                <>
                  {user}
                  {act("Invite member", "INVITE", { username }, !username)}
                  {picker("logo", "Team logo")}
                </>
              ) : (
                act("Leave team", "LEAVE")
              ))}
            {(draft || self?.consent !== row.competitionRevision) && (
              <details open={self?.consent !== row.competitionRevision}>
                <summary>My eligibility declaration</summary>
                <label>
                  <input
                    type="checkbox"
                    disabled={!draft || busy}
                    checked={!!declaration.shareProfile}
                    onChange={(ev) => {
                      accept(false);
                      declare({
                        ...declaration,
                        shareProfile: ev.target.checked,
                      });
                    }}
                  />{" "}
                  Include my profile name, self-declared skills and verified
                  education and experience with my declaration (optional).
                </label>
                {Object.entries(groups.Eligibility)
                  .filter(
                    ([key]) =>
                      !["evidence", "declarations"].includes(key) &&
                      row.details.competition[key],
                  )
                  .map(([key, label]) => (
                    <label key={key}>
                      {label} · {row.details.competition[key]}
                      <select
                        disabled={!draft || busy}
                        value={declaration.requirements[key] || ""}
                        onChange={(ev) => {
                          accept(false);
                          declare({
                            ...declaration,
                            requirements: {
                              ...declaration.requirements,
                              [key]: ev.target.value,
                            },
                          });
                        }}
                      >
                        <option disabled value="">
                          Select your declaration
                        </option>
                        <option value="MEETS">I meet this</option>
                        <option value="UNSURE">Needs verification</option>
                        <option value="NOT_MET">I do not meet this</option>
                      </select>
                      <span role="status">
                        {declaration.requirements[key] === "UNSURE" &&
                          "Explain what needs verification and add evidence if available."}
                        {declaration.requirements[key] === "NOT_MET" &&
                          (key === "preferred"
                            ? "This preference is optional."
                            : "Describe the gap for the eligibility reviewer.")}
                      </span>
                    </label>
                  ))}
                <p>
                  Self-declared answers are reviewed by people. They do not
                  trigger automatic rejection.
                </p>
                <label>
                  How I meet the requirements (self-declared)
                  <textarea
                    disabled={!draft || busy}
                    value={declaration.statement}
                    onChange={(ev) =>
                      declare({ ...declaration, statement: ev.target.value })
                    }
                  />
                </label>
                <label>
                  My contribution
                  <textarea
                    disabled={!draft || busy}
                    value={declaration.contribution}
                    onChange={(ev) =>
                      declare({ ...declaration, contribution: ev.target.value })
                    }
                  />
                </label>
                <ApplicationQuestions
                  questions={row.questions}
                  answers={declaration.answers}
                  disabled={busy || !draft}
                  onChange={(k, v) =>
                    declare({
                      ...declaration,
                      answers: { ...declaration.answers, [k]: v },
                    })
                  }
                  onFile={upload}
                />
                {draft &&
                  picker(
                    "evidence",
                    "Private supporting evidence · PDF or image, 5 MiB maximum",
                  )}
                {declarationText && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!acceptedDeclaration}
                      onChange={(ev) => setAcceptedTerms(ev.target.checked ? e.version : null)}
                    />
                    I accept the participant declaration · {declarationText}
                  </label>
                )}
                {confirm}
                {draft &&
                  act("Save registration draft", "DECLARE", {
                    declaration,
                    consent: false,
                  })}
                {act(
                  "Confirm declaration",
                  "DECLARE",
                  { declaration, consent, acceptedDeclaration },
                  !consent || (!!declarationText && !acceptedDeclaration),
                )}
              </details>
            )}
            {draft && leader && e.state !== "WAITLIST" && (
              <>
                <p>
                  {
                    e.members.filter(
                      (m) =>
                        m.state === "ACTIVE" &&
                        m.consent === row.competitionRevision,
                    ).length
                  }{" "}
                  of {e.members.filter((m) => m.state === "ACTIVE").length}{" "}
                  declarations confirmed.{" "}
                  {e.team &&
                    "Minimum team size " +
                      row.details.competition.minTeam +
                      "."}
                </p>
                {act(
                  "Submit registration",
                  "REGISTER",
                  { consent: true },
                  e.members.some(
                    (m) =>
                      m.state === "ACTIVE" &&
                      m.consent !== row.competitionRevision,
                  ) ||
                    (e.team &&
                      e.members.filter((m) => m.state === "ACTIVE").length <
                        row.details.competition.minTeam),
                )}
              </>
            )}
            {draft && leader && e.team && (
              <>
                <p>
                  Team evidence is shared with current members. Replacing it
                  requires each member to confirm again.
                </p>
                {picker("teamEvidence", "Evidence for the whole team")}
              </>
            )}
            {e.state === "APPROVED" && projectWindow === "UPCOMING" && (
              <p>
                Submissions open {row.details.competition.submitFrom} ·{" "}
                {row.details.competition.zone}.
              </p>
            )}
            {e.state === "APPROVED" && projectWindow === "CLOSED" && (
              <p>The submission window has closed.</p>
            )}
            {e.state === "APPROVED" && projectWindow === "OPEN" && (
              <Project {...{ row, e, busy, run, picker, act }} />
            )}
            {leader && act("Withdraw registration", "WITHDRAW", {}, e.exitOpen === false)}
          </>
        )
      )}
      {e.history?.length > 0 && (
        <details>
          <summary>Entry history</summary>
          <EntryHistory key={e.version} row={row} host={host} e={e} />
        </details>
      )}
    </article>
  );
}
function EntryHistory({ row, host, e }) {
  const [events, setEvents] = useState(e.history);
  const [more, setMore] = useState(e.moreHistory);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function older() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const result = await api.entries(row.id, host, {
        historyFor: e.id,
        before: events.at(-1).version,
      }, controller.signal);
      if (controller.signal.aborted) return;
      setEvents((previous) => [...previous, ...result.events]);
      setMore(result.more);
    } catch (err) {
      if (controller.signal.aborted) return;
      if ([401, 403, 404].includes(err.status)) {
        setEvents([]);
        setMore(false);
      }
      setError(err.message || "History unavailable. Try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  return (
    <>
          {events.map((h) => (
            <div key={h.version}>
              <p>
                {h.action} · round {h.round} {h.reason} · {new Date(h.createdAt).toLocaleString()} {h.note}
              </p>
              {h.revision !== undefined && (
                <details>
                  <summary>Terms at version {h.revision}</summary>
                  <p>{h.rules}</p>
                  <p>{h.instructions}</p>
                  {h.acceptedDeclaration && <p>Accepted declaration · {h.acceptedDeclaration}</p>}
                  <p>{h.rights}</p>
                </details>
              )}
              {h.project && (
                <details>
                  <summary>Submission version {h.version}</summary>
                  {h.files?.map((id, index) => (
                    <p key={id}>
                      <a download href={api.entryFile(row.id, host, id)}>
                        Version {h.version} attachment {index + 1}
                      </a>
                    </p>
                  ))}
                  <ChallengeApplicationPosts
                    requirements={h.postRequirements || row.postRequirements}
                    answers={h.project.posts}
                    readOnly
                  />
                  {Object.entries(fields).map(([k, label]) => (
                    <p key={k}>
                      {label} · {h.project[k]}
                    </p>
                  ))}
                </details>
              )}
            </div>
          ))}
      {error && <p role="alert">{error}</p>}
      {more && (
        <button type="button" disabled={loading} onClick={older}>
          {loading ? "Loading history…" : "Load older events"}
        </button>
      )}
    </>
  );
}
function Project({ row, e, busy, run, picker, act }) {
  const [project, set] = useState(() => ({
    posts: e.project?.posts || {},
    ...Object.fromEntries(
      Object.keys(fields).map((k) => [k, e.project?.[k] || ""]),
    ),
  }));
  const [dirty, mark] = useState(false),
    [confirmedVersion, agree] = useState(null);
  const round = row.details.competition.rounds?.[e.round - 1];
  const required = new Set([
    "title", "summary", "description", "ai", "contributors", ...(round?.requiredFields || []),
  ]);
  const [acceptedAt, acknowledge] = useState(null);
  const acceptedDeclaration = acceptedAt === e.version ? round?.declaration : undefined;
  const consent = confirmedVersion === e.version;
  const ready = consent && (!round?.declaration || !!acceptedDeclaration);
  const save = useRef(null);
  const [pendingDraft, scheduleSave] = useState(null);
  const [offline, setOffline] = useState(() => navigator.onLine === false);
  useEffect(() => {
    const sync = () => setOffline(navigator.onLine === false);
    window.addEventListener("offline", sync);
    window.addEventListener("online", sync);
    sync();
    return () => {
      window.removeEventListener("offline", sync);
      window.removeEventListener("online", sync);
    };
  }, []);
  const fieldId = useId();
  const c = row.details.competition;
  useEffect(() => {
    if (!dirty || e.submitted) return;
    const warn = (ev) => {
      ev.preventDefault();
      ev.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    const timeout = setTimeout(() => scheduleSave(project), 2000);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, e.submitted, project]);
  const store = async () => {
    scheduleSave(null);
    if (!busy && (await run(e, "SAVE", { project }))) mark(false);
  };
  useEffect(() => {
    save.current = store;
  });
  // A pending debounce must survive an upload or a temporary disconnection.
  // Consume it once. A rejected command still requires an edit or explicit retry.
  useEffect(() => {
    if (pendingDraft === project && dirty && !e.submitted && !busy && !offline)
      save.current?.();
  }, [pendingDraft, project, dirty, e.submitted, busy, offline]);
  return (
    <fieldset disabled={busy}>
      <legend>
        {c.rounds?.[e.round - 1]?.name || "Project"} · round {e.round}
      </legend>
      <p>{c.rounds?.[e.round - 1]?.instructions}</p>
      {c.rounds?.[e.round - 1] && (
        <p>Round deadline {c.rounds[e.round - 1].deadline} · {c.zone}</p>
      )}
      {e.submitted ? (
        <>
          <p>Project submitted</p>
          {e.leader && (
            <>
              {c.revisions && act("Revise submission", "REVISE")}
              {act("Withdraw submission", "RETRACT")}
            </>
          )}
        </>
      ) : (
        <>
          {Object.entries(fields).map(([k, label]) => (
            <div key={k}>
              <label htmlFor={fieldId + k}>
                {label}
                {required.has(k) ? " (required)" : ""}
              </label>
              <textarea
                id={fieldId + k}
                aria-required={required.has(k)}
                maxLength={k === "title" ? 180 : 4000}
                value={project[k]}
                onChange={(ev) => {
                  set({ ...project, [k]: ev.target.value });
                  mark(true);
                  acknowledge(null);
                  agree(null);
                }}
              />
            </div>
          ))}
          <ChallengeApplicationPosts
            requirements={row.postRequirements}
            answers={project.posts}
            onChange={(id, value) => {
              set({ ...project, posts: { ...project.posts, [id]: value } });
              mark(true);
              acknowledge(null);
              agree(null);
            }}
          />
          {picker("project", "Project attachment · PDF or image")}
          <button type="button" className="bw-op-secondary" disabled={offline} onClick={store}>
            Save project draft
          </button>
          {dirty && (
            <p role="status">
              {offline && pendingDraft === project
                ? "Offline. Keep this page open. Saving will resume when you reconnect."
                : busy && pendingDraft === project
                  ? "Draft waiting for the current change to finish."
                  : "Unsaved changes"}
            </p>
          )}
          {e.team && (
            <p role="status">
              Other contributors must confirm the saved project and attachments
              before the leader submits. Changes require new confirmations.
              Reload after teammates confirm. Confirmed by{" "}
              {e.confirmedBy?.join(", ") || "no members yet"}.
            </p>
          )}
          <>
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(ev) => agree(ev.target.checked ? e.version : null)}
              />{" "}
              I confirm originality, permission to use this material, the AI
              disclosure and the current competition terms.
            </label>
            {round?.declaration && (
              <label>
                <input
                  type="checkbox"
                  checked={!!acceptedDeclaration}
                  onChange={(event) => acknowledge(event.target.checked ? e.version : null)}
                />
                I accept this declaration · {round.declaration}
              </label>
            )}
            {e.leader
              ? act(
                  "Submit final project",
                  "SUBMIT",
                  { project, consent, acceptedDeclaration },
                  !ready || (e.team && dirty),
                )
              : act(
                  "Confirm saved project",
                  "ENDORSE",
                  { project, consent, acceptedDeclaration },
                  !ready || dirty,
                )}
          </>
        </>
      )}
    </fieldset>
  );
}
