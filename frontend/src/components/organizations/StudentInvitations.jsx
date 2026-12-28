import { useEffect, useState } from "react";
import { campusApi } from "../../api/campus";

const names = { GRADE_SCHOOL: "Grade School", TVET: "TVET", HIGHER_EDUCATION: "Higher education" };

export default function StudentInvitations({ id, engine }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    campusApi.invitations(id, engine, controller.signal).then(items => {
      if (!controller.signal.aborted) setRows(items);
    }).catch(e => {
      if (!controller.signal.aborted && !(e.status === 404 && !engine)) setError(e.message);
      if (!controller.signal.aborted && !engine && e.status === 404) setRows([]);
    });
    return () => controller.abort();
  }, [id, engine, revision]);
  function refresh() {
    setError("");
    setRows(null);
    setRevision(n => n + 1);
  }
  async function act(work, confirmation) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await work();
      setUsername("");
      setMessage(confirmation);
      refresh();
    } catch (e) {
      setError(e.message);
      setRows(null);
    } finally {
      setBusy(false);
    }
  }
  if (!engine && rows?.length === 0 && !message) return null;
  return <section aria-label={engine ? names[engine] + " invitations" : "My student invitations"}>
    <h3>{engine ? "Invite a student" : "Student invitations"}</h3>
    <p>Acceptance confirms interest. The institution must complete registration separately.</p>
    {engine && <form onSubmit={e => {
      e.preventDefault();
      void act(() => campusApi.inviteStudent(id, engine, username.trim()), "Invitation sent.");
    }}>
      <label>BrightWay username <input value={username} onChange={e => setUsername(e.target.value)}
        autoComplete="off" pattern="[a-zA-Z0-9_]{3,30}" required maxLength={30} /></label>
      <button disabled={busy || !rows}>Send invitation</button>
    </form>}
    {error ? <div role="alert">{error} <button onClick={refresh}>Reload invitations</button></div> :
      !rows ? <p role="status">Loading invitations…</p> : <p role="status">{message || (!rows.length ? "No invitations yet." : "")}</p>}
    {rows?.map(row => <article key={row.id}>
      <h4 style={{ overflowWrap: "anywhere" }}>{engine ? "@" + row.recipient.username : row.institution + " · " + names[row.engine]}</h4>
      {row.state === "PENDING" ? <>
        <p>Expires {new Date(row.expiresAt).toLocaleString()}</p>
        {engine ? <button disabled={busy} onClick={() => act(() => campusApi.revokeStudent(id, row.id), "Invitation revoked.")}>Revoke</button> :
          <>{["ACCEPT", "DECLINE"].map(choice => <button key={choice} disabled={busy}
            onClick={() => act(() => campusApi.respondStudent(id, row.id, choice), choice === "ACCEPT" ? "Invitation accepted." : "Invitation declined.")}>
            {choice === "ACCEPT" ? "Accept" : "Decline"}</button>)}</>}
      </> : <p>{row.state}</p>}
    </article>)}
  </section>;
}
