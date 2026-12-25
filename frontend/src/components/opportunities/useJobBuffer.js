import { useEffect, useRef, useState } from "react";
import { opportunitiesApi as api } from "../../api/opportunities";

// JSONB can reorder object keys while preserving the draft.
const canonical = value => JSON.stringify(value, (_, item) =>
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key,item[key]])) : item);

export default function useJobBuffer(id, draft, setDraft, persisted) {
  const [state,setState] = useState("Loading job draft…");
  const [ready,setReady] = useState(false);
  const version = useRef(null), queue = useRef(Promise.resolve());
  const latest = useRef(draft);
  useEffect(() => { latest.current = draft; },[draft]);
  const enabled = id && draft.type === "JOB";
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const start = latest.current;
    version.current = null;
    queue.current = queue.current.then(async () => {
      if (!active) return;
      try {
        const data = await api.jobDraft(id);
        if (!active) return;
        if (data.payload) {
          const local = latest.current;
          const edited = start !== local || local.title || local.description || local.location || local.questions.length || local.jobDetails || Object.keys(local.details).some(k=>!["eligibilityVersion","cvStatus","requireCv","vacancies"].includes(k));
          if (edited && canonical(local) !== canonical(data.payload)) {
            if (!window.confirm("A different job draft exists on BrightWay. Restore it and replace your local changes? Cancel keeps your local work with autosave paused.")) {
              setState("Local changes retained · server autosave paused");
              return;
            }
          }
          setDraft(current => current === local ? { ...current, ...data.payload } : current);
        }
        version.current = data.version;
        setState(data.payload ? "Job draft recovered" : "Job draft autosave enabled");
        setReady(true);
      } catch { if (active) setState("Server draft unavailable · keep this tab open"); }
    });
    return () => { active = false; };
  },[enabled,id,setDraft]);
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        if (persisted.current || version.current == null) return;
        setState("Saving job draft…");
        try {
          const data = await api.jobDraft(id,{draft,expectedVersion:version.current});
          version.current = data.version;
          setState("Job draft autosaved to BrightWay");
        } catch (e) {
          if (e.status === 409) version.current = null;
          setState(e.status === 409 ? "Draft changed elsewhere · autosave paused" : "Autosave failed · keep this tab open and retry with an edit");
        }
      });
    },800);
    return () => clearTimeout(timer);
  },[enabled,id,ready,draft,persisted]);
  async function clear() {
    await queue.current;
    if (enabled && version.current != null) await api.jobDraft(id,{draft:null,expectedVersion:version.current});
  }
  return {state,clear};
}
