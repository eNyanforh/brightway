import { Participation } from "./Participation";
import { useState } from "react";
import {
  groups,
  dates,
  counts,
  options,
  roles,
  phase,
  instant,
} from "../../../../shared/competition.mjs";
import { challengePrizeValue } from "../../../../shared/challenges.mjs";
import { opportunitiesApi as api } from "../../api/opportunities";
import "./competition.css";

export function CompetitionFields({ draft, field, lockedForm }) {
  const [timeline, expand] = useState(false);
  const c = draft.details?.competition || {
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    rounds: [],
  };
  const set = (patch) => field("details", { competition: { ...c, ...patch } });
  const input = (key, label, type = "text") => (
    <label key={key}>
      {label}
      <input
        type={type}
        min={type === "number" ? 1 : undefined}
        maxLength={2000}
        value={c[key] ?? ""}
        onChange={(e) =>
          set({
            [key]:
              type === "number"
                ? e.target.value
                  ? Number(e.target.value)
                  : undefined
                : e.target.value,
          })
        }
      />
    </label>
  );
  return (
    <section className="competition">
      <h4>Competition settings</h4>
      <label><input type="checkbox" disabled={lockedForm} checked={!!c.participation} onChange={e=>set({participation:e.target.checked})}/> Separate registration, team setup and private project submission</label>
      {c.participation&&<label><input type="checkbox" disabled={lockedForm} checked={!!c.revisions} onChange={e=>set({revisions:e.target.checked})}/> Allow project revisions before the round deadline</label>}
      <label>
        Cover crop position
        <input
          type="range"
          min="0"
          max="100"
          value={c.position ?? 50}
          onChange={(e) => set({ position: Number(e.target.value) })}
        />
      </label>
      <details>
        <summary>Format, access and capacity</summary>
        <div className="competition-grid">
          {Object.entries(options).map(([key, list]) => (
            <label key={key}>
              {
                {
                  mode: "Participation",
                  access: "Registration access",
                  format: "Delivery",
                  scope: "Geographic scope",
                  difficulty: "Difficulty",
                }[key]
              }
              <select
                value={c[key] || list[0]}
                disabled={lockedForm && key === "access"}
                onChange={(e) =>
                  set({
                    [key]: e.target.value,
                    ...(key === "mode" && e.target.value === "Individual"
                      ? { minTeam: undefined, maxTeam: undefined }
                      : {}),
                  })
                }
              >
                {list.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          {Object.entries(counts).map(([k, label]) =>
            k.endsWith("Team") && (!c.mode || c.mode === "Individual")
              ? null
              : input(k, label, "number"),
          )}
        </div>
        <p>
          Listings are discoverable. Invitation-only registration requires an
          invitation. One representative registers each team.
        </p>
        <label>
          <input
            type="checkbox"
            disabled={lockedForm}
            checked={!!c.approval}
            onChange={(e) => set({ approval: e.target.checked })}
          />{" "}
          Require publication approval by another primary administrator
        </label>
      </details>
      {Object.entries(groups).map(([title, fields]) => (
        <details key={title}>
          <summary>{title}</summary>
          <div className="competition-grid">
            {Object.entries(fields).map(([k, label]) => (
              <label key={k}>
                {label}
                <textarea
                  rows={2}
                  maxLength={k === "website" ? 500 : 2000}
                  value={c[k] || ""}
                  onChange={(e) => set({ [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </details>
      ))}
      <details>
        <summary onClick={() => expand(true)}>Timeline and rounds</summary>
        <p>
          Times use the selected timezone. The main deadline closes initial
          submissions. Later rounds must follow it.
        </p>
        <label>
          Timezone
          <select
            value={c.zone}
            onChange={(e) => set({ zone: e.target.value })}
          >
            {[
              ...new Set([
                c.zone,
                "UTC",
                ...(timeline ? Intl.supportedValuesOf("timeZone") : []),
              ]),
            ].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
        <div className="competition-grid">
          {Object.entries(dates).map(([k, v]) => input(k, v, "datetime-local"))}
        </div>
        {c.rounds.map((r, i) => (
          <fieldset key={i}>
            <legend>Round {i + 1}</legend>
            {Object.entries({
              name: "Round name",
              description: "Description",
              instructions: "Instructions",
              deadline: "Round deadline",
            }).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  required={key === "name" || key === "deadline"}
                  type={key === "deadline" ? "datetime-local" : "text"}
                  value={r[key]}
                  onChange={(e) =>
                    set({
                      rounds: c.rounds.map((a, n) =>
                        i === n ? { ...a, [key]: e.target.value } : a,
                      ),
                    })
                  }
                />
              </label>
            ))}
            {c.participation && (
              <fieldset disabled={lockedForm}>
                <legend>Additional requirements for round {i + 1}</legend>
                <label>
                  Declaration each contributor must accept (optional)
                  <textarea
                    maxLength={2000}
                    value={r.declaration || ""}
                    onChange={(event) => set({
                      rounds: c.rounds.map((a, n) => i === n
                        ? { ...a, declaration: event.target.value } : a),
                    })}
                  />
                </label>
                {Object.entries({
                  problem: "Problem", solution: "Solution", objectives: "Objectives",
                  impact: "Expected impact", method: "Methodology", repository: "Repository URL",
                  demo: "Demo URL", website: "Website URL", portfolio: "Portfolio URL", video: "Video URL",
                }).map(([key, title]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={!!r.requiredFields?.includes(key)}
                      onChange={(event) => {
                        const keys = new Set(r.requiredFields);
                        if (event.target.checked) keys.add(key);
                        else keys.delete(key);
                        set({ rounds: c.rounds.map((a, n) => i === n
                          ? { ...a, requiredFields: [...keys] } : a) });
                      }}
                    />
                    Require {title}
                  </label>
                ))}
              </fieldset>
            )}
            <button
              type="button"
              onClick={() =>
                set({ rounds: c.rounds.filter((_, n) => n !== i) })
              }
            >
              Remove round
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={c.rounds.length >= 12}
          onClick={() =>
            set({
              rounds: [
                ...c.rounds,
                { name: "", instructions: "", description: "", deadline: "" },
              ],
            })
          }
        >
          Add round
        </button>
      </details>
    </section>
  );
}
export function Distribution({ prize, onChange }) {
  if ("description" in prize) return null;
  const field = (k, v) => onChange({ ...prize, [k]: v });
  return (
    <details className="competition">
      <summary>Reward allocation</summary>
      <label>
        Place
        <select
          value={prize.place || "General"}
          onChange={(e) => field("place", e.target.value)}
        >
          {[
            "General",
            "First",
            "Second",
            "Third",
            "Category",
            "Recognition",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {Object.entries({
        rewards: "Recipients",
        category: "Award category",
        sponsor: "Responsible sponsor",
        conditions: "Distribution conditions",
        allocation: "Team allocation",
      }).map(([k, label]) => (
        <label key={k}>
          {label}
          <input
            value={prize[k] ?? ""}
            type={k === "rewards" ? "number" : "text"}
            min="1"
            maxLength={k === "category" ? 120 : k === "sponsor" ? 180 : 500}
            onChange={(e) =>
              field(
                k,
                k === "rewards"
                  ? e.target.value
                    ? Number(e.target.value)
                    : undefined
                  : e.target.value,
              )
            }
          />
        </label>
      ))}
    </details>
  );
}
export function Terms({ row }) {
  const c = row.details?.competition;
  if (!c) return null;
  return (
    <div className="competition">
      <h3>Competition guide</h3>
      <p>
        {Object.entries(options)
          .map(([k, v]) => c[k] || v[0])
          .join(" · ")}
      </p>
      {c.mode && c.mode !== "Individual" && (
        <p>One representative registers each team.</p>
      )}
      <p>
        Save your entry before registration closes. Submit it before the final
        deadline.
      </p>
      <p>Times in {c.zone}</p>
      <dl>
        {Object.entries({
          ...counts,
          ...Object.assign({}, ...Object.values(groups)),
          ...dates,
        }).map(([k, v]) =>
          c[k] ? (
            <div key={k}>
              <dt>{v}</dt>
              <dd>
                {k === "website" && /^https:\/\//.test(c[k]) ? (
                  <a href={c[k]} rel="noopener noreferrer" target="_blank">
                    {c[k]}
                  </a>
                ) : dates[k] ? (
                  c[k].replace("T", " ")
                ) : (
                  c[k]
                )}
              </dd>
            </div>
          ) : null,
        )}
      </dl>
      {c.rounds.map((r, i) => (
        <p key={i}>
          <strong>
            {i + 1}. {r.name}
          </strong>{" "}
          {r.description} {r.instructions} {r.deadline.replace("T", " ")}
        </p>
      ))}
      {row.prizes?.map((p, i) => (
        <p key={i}>
          {[
            p.place,
            challengePrizeValue(p),
            p.category,
            p.rewards &&
              p.rewards + (p.rewards === 1 ? " recipient" : " recipients"),
            p.sponsor,
            p.conditions,
            p.allocation,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ))}
    </div>
  );
}
export function CompetitionPanel({ org, row, refresh }) {
  const [data, show] = useState(),
    [busy, lock] = useState(false),
    [error, say] = useState(""),
    [username, name] = useState(""),
    [role, assign] = useState("MANAGER"),
    [date, extend] = useState(""),
    [announcement, writeAnnouncement] = useState(""),
    [receipt, setReceipt] = useState(""),
    [index, pick] = useState(0);
  const c = row.details?.competition;
  async function run(action, fields = {}, before) {
    if (
      busy ||
      (action &&
        !window.confirm(action.replaceAll("_", " ") + " · " + row.title + "?"))
    )
      return;
    lock(true);
    say("");
    try {
      if (action === "EXTEND")
        fields.deadline = instant(date, c?.zone || "UTC");
      const result = await api.competition(
        org,
        row.id,
        action
          ? { action, expectedVersion: row.version, ...fields }
          : undefined,
        before,
      );
      if (action) {
        if (action === "ANNOUNCE") {
          writeAnnouncement("");
          setReceipt("Announcement saved. Open configuration history for the recipient count.");
        }
        show(null);
        await refresh();
      } else {
        show(
          before
            ? { ...result, history: [...data.history, ...result.history] }
            : result,
        );
        pick(before ? data.history.length : 0);
      }
    } catch (e) {
      say(e.message);
      if (!before || [401, 403, 404].includes(e.status)) show(null);
    } finally {
      lock(false);
    }
  }
  const current = data?.history[index],
    previous = data?.history[index + 1];
  return (
    <section className="competition">
      {c?.participation && row.publishedAt && <Participation row={row} host={org}/>}
      <p>
        {phase(row)} · {c?.zone || "UTC"}{" "}
        {c?.registerBy && " · Register by " + c.registerBy.replace("T", " ")}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => (data ? show(null) : run())}
      >
        {busy ? "Updating…" : data ? "Hide competition" : "Manage competition"}
      </button>
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => refresh()}>
            Reload listings
          </button>
        </p>
      )}
      {receipt && <p role="status">{receipt}</p>}
      {data && (
        <fieldset disabled={busy}>
          <legend>{data.phase}</legend>
          <p>
            {data.registered} registered · {c?.limit || "No set"} entry limit
          </p>
          {row.approvalBy ? (
            <>
              <p>Awaiting independent publication approval</p>
              <button onClick={() => run("RETURN")}>Return for revision</button>
            </>
          ) : (
            <>
              {c?.participation && row.status === "PUBLISHED" &&
                ["ADMIN", "MANAGER"].includes(data.role) && (
                  <details>
                    <summary>Announce to approved participants</summary>
                    <label>
                      In-app announcement
                      <input
                        maxLength={150}
                        value={announcement}
                        onChange={(event) => {
                          setReceipt("");
                          writeAnnouncement(event.target.value);
                        }}
                      />
                    </label>
                    <p>All active members of approved entries receive this update. Omit personal information.</p>
                    <button type="button" disabled={!announcement.trim()}
                      onClick={() => run("ANNOUNCE", { announcement })}>
                      Send announcement
                    </button>
                  </details>
                )}
              {data.role !== "COORDINATOR" &&
                c?.approval &&
                ["DRAFT", "PAUSED"].includes(row.status) && (
                  <button onClick={() => run("REQUEST")}>
                    Request approval
                  </button>
                )}
              {row.status === "PUBLISHED" &&
                data.phase !== "Submission closed" && (
                  <>
                    {c && (
                      <button
                        onClick={() =>
                          run(
                            row.registrationClosed
                              ? "OPEN_REGISTRATION"
                              : "CLOSE_REGISTRATION",
                          )
                        }
                      >
                        {row.registrationClosed
                          ? "Reopen registration"
                          : "Close registration"}
                      </button>
                    )}
                    {data.role !== "COORDINATOR" && (
                      <>
                        <label>
                          Later deadline ({c?.zone || "UTC"})
                          <input
                            type="datetime-local"
                            value={date}
                            onChange={(e) => extend(e.target.value)}
                          />
                        </label>
                        <button disabled={!date} onClick={() => run("EXTEND")}>
                          Extend deadline
                        </button>
                      </>
                    )}
                  </>
                )}
              {data.role === "ADMIN" &&
                !["CANCELLED", "REMOVED"].includes(row.status) && (
                  <>
                    <label>
                      BrightWay username
                      <input
                        value={username}
                        onChange={(e) => name(e.target.value)}
                      />
                    </label>
                    <label>
                      Assignment
                      <select
                        value={role}
                        onChange={(e) => assign(e.target.value)}
                      >
                        {Object.entries(roles).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={!username.trim()}
                      onClick={() => run("ASSIGN", { username, role })}
                    >
                      Assign or replace role
                    </button>
                  </>
                )}
            </>
          )}
          {data.members.map((m) => (
            <p key={m.username}>
              {m.username} · {roles[m.role]}{" "}
              {data.role === "ADMIN" && row.status !== "REMOVED" && (
                <button onClick={() => run("REVOKE", { username: m.username })}>
                  Revoke
                </button>
              )}
            </p>
          ))}
          <details>
            <summary>Configuration and history</summary>
            {current ? (
              <>
                <label>
                  Revision
                  <select
                    value={index}
                    onChange={(e) => pick(Number(e.target.value))}
                  >
                    {data.history.map((h, i) => (
                      <option key={h.version} value={i}>
                        {h.version} · {h.action} ·{" "}
                        {new Date(h.createdAt).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </label>
                {data.nextBefore && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(undefined, {}, data.nextBefore)}
                  >
                    Load older revisions
                  </button>
                )}
                {current.action === "ANNOUNCE" && (
                  <p>Sent to {current.snapshot.delivered} participants · {current.snapshot.announcement}</p>
                )}
                {previous && (
                  <p>
                    Changed since version {previous.version} —{" "}
                    {Object.keys(current.snapshot)
                      .filter(
                        (k) =>
                          !["version", "updatedAt"].includes(k) &&
                          JSON.stringify(current.snapshot[k]) !==
                            JSON.stringify(previous.snapshot[k]),
                      )
                      .join(", ") || "Staff or status"}
                  </p>
                )}
                <p>
                  {current.snapshot.title} · {current.snapshot.deadline}
                </p>
                <p>{current.snapshot.description}</p>
                <Terms row={current.snapshot} />
              </>
            ) : (
              <p>History starts with the next change.</p>
            )}
          </details>
        </fieldset>
      )}
    </section>
  );
}
