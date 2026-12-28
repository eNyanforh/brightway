import { useEffect, useRef, useState } from "react";
import { institutionalFinance as request } from "../../api/campus";
import "./billing.css";

const money = (currency, value) => {
  const digits = String(value).padStart(3, "0");
  return currency + " " + digits.slice(0, -2) + "." + digits.slice(-2);
};
function cents(value) {
  const [whole, part = ""] = value.split(".");
  return BigInt(whole + part.padEnd(2, "0")).toString();
}
function Amount({ name = "amount" }) {
  return <label>Amount<input name={name} inputMode="decimal" pattern="[0-9]{1,12}([.][0-9]{1,2})?" placeholder="0.00" required /></label>;
}
function Schedule({ save, periods, programs }) {
  const [periodId, setPeriodId] = useState("");
  const period = periods.find(p => p.id === periodId);
  const [count, setCount] = useState(1);
  return <details><summary>New fee schedule</summary>
    <form onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const lines = fields.getAll("label").map((label, i) => ({ label, kind: fields.getAll("kind")[i], cents: cents(fields.getAll("amount")[i]) }));
      save({ action: "SCHEDULE", periodId: periodId || undefined, year: fields.get("year") || undefined, term: fields.get("term") || undefined, programId: fields.get("programId") || undefined,
        effective: fields.get("effective"), until: fields.get("until"), currency: fields.get("currency"), lines });
    }}>
      <label>Academic period<select value={periodId} onChange={e => setPeriodId(e.target.value)}>
        <option value="">Enter year and term manually</option>
        {periods.map(p => <option key={p.id} value={p.id}>{p.year} · {p.term} {programs.find(item => item.id === p.programId)?.name}</option>)}
      </select></label>
      {!period && <><label>Academic year<input name="year" required /></label><label>Term<input name="term" required /></label></>}
      <label>Program or class<select key={periodId} name="programId" defaultValue={period?.programId ?? ""} disabled={!!period?.programId}>
        <option value="">All programs</option>
        {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>Valid from<input type="date" name="effective" required /></label><label>Valid through<input type="date" name="until" required /></label>
      <label>Currency<select name="currency"><option>LRD</option><option>USD</option></select></label>
      {Array.from({ length: count }, (_, i) => <fieldset key={i}><legend>Charge {i + 1}</legend>
        <label>Category<select name="kind"><option>TUITION</option><option>REGISTRATION</option><option>OTHER</option></select></label>
        <label>Description<input name="label" required /></label><Amount />
      </fieldset>)}
      <button type="button" disabled={count >= 30} onClick={() => setCount(n => n + 1)}>Add charge</button>
      <button type="button" disabled={count === 1} onClick={() => setCount(n => n - 1)}>Remove last charge</button>
      <button>Save fee schedule</button>
    </form></details>;
}

function Action({ action, title, parentId, save }) {
  return <details><summary>{title}</summary><form onSubmit={event => {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    if (input.amount) { input.cents = cents(input.amount); delete input.amount; }
    if (window.confirm(title + "?")) save({ action, parentId, ...input });
  }}>
    {action === "ISSUE" && <><label>Learner username<input name="username" required /></label><label>Due date<input type="date" name="due" required /></label></>}
    {["PAYMENT", "CREDIT"].includes(action) && <Amount />}
    {action === "PAYMENT" && <label>Payment reference<input name="reference" required /></label>}
    {["CREDIT", "CANCEL", "REVERSE"].includes(action) && <><label>Reason<input name="reason" maxLength={120} required /></label><label>Evidence reference<input name="evidence" maxLength={120} required /></label></>}
    <button>{title}</button>
  </form></details>;
}

function Invoice({ invoice: row, save }) {
  return <article><h4>{row.username} · {row.year} / {row.term} · {row.status}</h4>
    <p>Invoice {row.id} · Issued {row.issued.slice(0, 10)} · Due {row.due}</p>
    {row.lines.map((line, i) => <p key={i}>{line.label} · {money(row.currency, line.cents)}</p>)}
    <strong>Total {money(row.currency, row.cents)} · Outstanding {money(row.currency, row.outstanding)}</strong>
    {row.actorId && <p>Issued by {row.actorId}</p>}
    {row.entries.map(e => <div key={e.id}><p>{e.action === "PAYMENT" ? "Receipt" : e.action} {e.id} · {e.date.slice(0, 10)} {e.cents && money(row.currency, e.cents)} {e.reference} {e.reason} {e.actorId}</p>
      {e.reversedAt ? <p>Reversed {e.reversedAt.slice(0, 10)} {e.reversal?.reason} {e.reversal?.actorId}</p> :
        save && e.action === "PAYMENT" && <Action action="REVERSE" title="Request payment reversal" parentId={e.id} save={save} />}
    </div>)}
    {save && row.outstanding !== "0" && <><Action action="PAYMENT" title="Record manual payment" parentId={row.id} save={save} />
      <Action action="CREDIT" title="Request credit" parentId={row.id} save={save} /></>}
    {save && row.status !== "CANCELLED" && <Action action="CANCEL" title="Request cancellation" parentId={row.id} save={save} />}
  </article>;
}

function Review({ data, save }) {
  return <>
    <h3>Correction requests</h3>
    {data.requests?.map(r => <article key={r.id}>
      <h4>{r.action} · {money(r.currency, r.cents)} · {r.decision || "Pending independent review"}</h4>
      <p>Record {r.parentId} · Recorded by {r.source} · Requested by {r.proposer}</p>
      <p>{r.reason} · Evidence reference {r.evidence}</p>
      {r.decision && <p>Reviewed by {r.reviewer} · {r.note}</p>}
      {r.canReview && <form onSubmit={event => {
        event.preventDefault();
        const decision = event.nativeEvent.submitter?.value;
        if (decision && window.confirm(decision + " this request?"))
          save({ action: "REVIEW", parentId: r.id, decision, reason: new FormData(event.currentTarget).get("reason") });
      }}>
        <label>Review reason<input name="reason" required maxLength={120} /></label>
        <button value="REJECT">Reject correction</button><button value="APPROVE">Approve correction</button>
      </form>}
    </article>)}
    <h3>Daily collections (UTC)</h3>
    {data.collections?.map(day => <article key={day.day}>
      <h4>{day.day} · {day.cancellations} cancellations</h4>
      {Object.entries(day.totals).map(([currency, t]) => <p key={currency}>Receipts {money(currency, t.PAYMENT)} · Reversals {money(currency, t.REVERSE)} · Credits {money(currency, t.CREDIT)}</p>)}
      {day.closedBy ? <p>Closed by {day.closedBy} · {day.reason} · {day.evidence}</p> :
        day.canClose ? <form onSubmit={event => {
          event.preventDefault();
          if (window.confirm("Confirm reconciliation of all entries for " + day.day + "?"))
            save({ action: "CLOSE", day: day.day, snapshot: day.snapshot, ...Object.fromEntries(new FormData(event.currentTarget)) });
        }}>
          <label>Reconciliation note<input name="reason" required maxLength={120} /></label>
          <label>Evidence reference<input name="evidence" required maxLength={120} /></label>
          <button>Close daily collections</button>
        </form> : <p>Awaiting an independent reviewer after the end of the day.</p>}
    </article>)}
  </>;
}

function Records({ campusId, engine, linkId, manage }) {
  const [data, setData] = useState(null), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const life = useRef(null), retry = useRef(null), saving = useRef(false);
  useEffect(() => {
    const controller = new AbortController(), signal = controller.signal;
    life.current = controller;
    const query = linkId ? { engine, linkId } : { engine };
    const close = () => { controller.abort(); setData(null); setMessage("Reopen to check current access."); };
    const hide = () => { if (document.hidden) close(); };
    let timer, expiry, watchdog;
    async function check(result) {
      watchdog = setTimeout(close, 5000);
      const latest = await request(campusId, "/access", query, null, signal);
      clearTimeout(watchdog);
      if (!result.grantId || latest.grantId !== result.grantId || Date.parse(result.expires) <= Date.now()) throw Error("Financial permission expired.");
    }
    async function read() {
      try {
        const result = await request(campusId, manage ? "" : "/statement", query, null, signal);
        if (linkId) await check(result);
        if (signal.aborted) return;
        if (linkId) {
          const poll = async () => {
            if (signal.aborted) return;
            try { await check(result); if (!signal.aborted) timer = setTimeout(poll, 10000); }
            catch { if (!signal.aborted) close(); }
          };
          timer = setTimeout(poll, 10000);
          const remaining = Date.parse(result.expires) - Date.now();
          if (remaining < 2147483647) expiry = setTimeout(close, remaining);
        }
        setData(result);
      } catch (error) { clearTimeout(watchdog); if (!signal.aborted) setMessage(error.message); }
    }
    if (linkId && (document.hidden || navigator.onLine === false)) close();
    else read();
    if (linkId) window.addEventListener("offline", close);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", close);
    window.addEventListener("focus", close);
    return () => {
      controller.abort(); clearTimeout(timer); clearTimeout(expiry); clearTimeout(watchdog);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", close);
      window.removeEventListener("focus", close);
      window.removeEventListener("offline", close);
    };
  }, [campusId, engine, linkId, manage, revision]);
  async function save(input) {
    const signal = life.current.signal;
    if (saving.current || signal.aborted) return;
    saving.current = true; setBusy(true);
    const signature = JSON.stringify(input);
    if (retry.current?.signature !== signature) retry.current = { signature, requestKey: crypto.randomUUID() };
    try {
      await request(campusId, manage ? "" : "/consent", null, { ...input, engine, requestKey: retry.current.requestKey }, signal);
      if (!signal.aborted) {
        retry.current = null; setData(null); setMessage("Saved."); setRevision(n => n + 1);
      }
    } catch (error) {
      if (!signal.aborted) { if ([401, 403, 404].includes(error.status)) setData(null); setMessage(error.message); }
    } finally { saving.current = false; setBusy(false); }
  }
  const loading = !data && !message;
  return <div aria-busy={busy || loading}>
    {loading && <p role="status">Loading institutional finance…</p>}
    {!data && message && !busy && <button type="button" onClick={() => { setMessage(""); setRevision(n => n + 1); }}>Refresh financial access</button>}
    {message && <p role="status">{message}</p>}
    {data && <fieldset disabled={busy}>
      <legend>{manage ? "Institutional accounts" : "Statement"}</legend>
      {manage && <><Review data={data} save={save} /><Schedule save={save} periods={data.periods} programs={data.programs} />
        {data.schedules.map(f => <article key={f.id}><h4>{f.year} / {f.term} · {money(f.currency, f.cents)}</h4>
          <p>{f.effective} – {f.until} · {f.programName || f.programId || "All programs"}</p>
          <p>{f.lines.map(l => l.label + " " + money(f.currency, l.cents)).join(" · ")}</p>
          <Action action="ISSUE" title="Issue invoice" parentId={f.id} save={save} /></article>)}</>}
      {data.sponsors?.map(s => <article key={s.linkId}><h4>Sponsor · {s.username}</h4>
        {s.grantId ? <><p>Access expires {new Date(s.expires).toLocaleString()}</p>
          <button onClick={() => save({ action: "REVOKE", parentId: s.grantId })}>Revoke financial access</button></> :
          <form onSubmit={event => {
            event.preventDefault();
            const expires = new Date(new FormData(event.currentTarget).get("until")).toISOString();
            if (window.confirm("Share all past and future invoices, balances and receipts for this institution and education track with " + s.username + " until " + expires + "?"))
              save({ action: "GRANT", linkId: s.linkId, expires });
          }}><label>Access ends (local time)<input name="until" type="datetime-local" required /></label><button>Share financial history</button></form>}
      </article>)}
      <h3>Invoice history</h3>
      {!data.invoices.length && <p>No invoices issued.</p>}
      {[...new Set(data.invoices.map(i => i.currency))].map(currency => <p key={currency}>Outstanding · {money(currency,
        data.invoices.filter(i => i.currency === currency).reduce((sum, i) => sum + BigInt(i.outstanding), 0n))}</p>)}
      {data.invoices.map(i => <Invoice key={i.id} invoice={i} save={manage ? save : null} />)}
    </fieldset>}
  </div>;
}

export default function InstitutionalFinance({ campusId, engines, engine = "GRADE_SCHOOL", linkId }) {
  const [open, setOpen] = useState(false), [selected, setSelected] = useState(engines?.[0] ?? engine);
  return <section className="bw-billing bw-institutional">
    <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? "Close institutional finance" : "Institutional fees and receipts"}</button>
    {open && <>{engines && <label>Education track<select value={selected} onChange={e => setSelected(e.target.value)}>
      {engines.map(e => <option key={e} value={e}>{e.replaceAll("_", " ")}</option>)}</select></label>}
      <Records key={[campusId, engines ? selected : engine, linkId, !!engines].join(":")} campusId={campusId} engine={engines ? selected : engine} linkId={linkId} manage={!!engines} /></>}
  </section>;
}
