import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { campusApi } from "../../api/campus";
import { subscribeFocus } from "../../auth/focus-refresh";

async function resolveEntry(id, signal) {
  try {
    const value = await campusApi.onboarding(id, signal);
    if (!value.eligible) return null;
    return { id, active: value.campus?.status === "ACTIVE",
      paused: value.campus?.status === "PAUSED", started: value.draft.version > 0 };
  } catch (error) {
    if (signal.aborted || error.status !== 403) return null;
    // Only the primary administrator can open onboarding. Staff use the
    // selected institution's current areas, including scoped assignments.
    const workspace = await campusApi.workspace(id, "overview", signal);
    if (workspace.organization?.id !== id || !workspace.areas?.some(area => area.key === "overview")) return null;
    return { id, active: true, degree: workspace.areas.some(area => area.key === "degree") };
  }
}

export default function CampusActivationEntry({ id }) {
  const [entry, setEntry] = useState(null);
  useEffect(() => {
    let current;
    async function refresh() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      setEntry(null);
      try {
        const next = await resolveEntry(id, signal);
        if (!signal.aborted) setEntry(next);
      } catch {
        // A denied or unavailable workspace leaves no staff shortcut.
      }
    }
    const unsubscribe = subscribeFocus(refresh);
    void refresh();
    return () => { unsubscribe(); current.abort(); };
  }, [id]);
  if (entry?.id !== id) return null;
  const root = "/campus/" + encodeURIComponent(id);
  return <p>
    <Link to={entry.active ? root : root + "/setup"}>{entry.active ? "Open Virtual Campus" : entry.paused ? "Review paused Campus" : entry.started ? "Resume Campus setup" : "Activate Virtual Campus"}</Link>
    {entry.degree && <> · <Link to={root + "/degree"}>Open Higher education</Link></>}
  </p>;
}
