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
  const latest = useRef(draft), confirmed = useRef(null);
  useEffect(() => { latest.current = draft; },[draft]);
  const challenge=draft.type==="CHALLENGE";
  const save=challenge?api.competitionBuffer:api.jobDraft;
  const enabled=id && (challenge||draft.type==="JOB");
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const start = latest.current;
    version.current = null;
    queueMicrotask(()=>{if(active)setReady(false)});
    queue.current = queue.current.then(async () => {
      if (!active) return;
      try {
        const data = await save(id);
        if (!active) return;
        if (data.payload) {
          const local = latest.current;
          const edited = start !== local || local.title || local.description || (!challenge&&local.location) || local.questions.length || local.jobDetails || !challenge&&Object.keys(local.details).some(k=>!["eligibilityVersion","cvStatus","requireCv","vacancies"].includes(k));
          if (edited && canonical(local) !== canonical(data.payload)) {
            if (!window.confirm("A different draft exists on BrightWay. Restore it and replace your local changes? Cancel keeps your local work with autosave paused.")) {
              setState("Local changes retained · server autosave paused");
              return;
            }
          }
          setDraft(current => current === local ? { ...current, ...data.payload } : current);
        }
        confirmed.current = data.payload ? canonical(data.payload) : null;
        version.current = data.version;
        setState(data.payload ? "Job draft recovered" : "Job draft autosave enabled");
        setReady(true);
      } catch { if (active) setState("Server draft unavailable · keep this tab open"); }
    });
    return () => { active = false; };
  },[enabled,id,setDraft,save,challenge]);
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        if (persisted.current || version.current == null) return;
        // A recovered tab must not acquire a new version until it actually edits.
        if (challenge && confirmed.current === canonical(draft)) {
          setState("Challenge draft autosaved to BrightWay");
          return;
        }
        setState("Saving job draft…");
        try {
          const data = await save(id,{draft,expectedVersion:version.current});
          confirmed.current = canonical(draft);
          version.current = data.version;
          setState("Job draft autosaved to BrightWay");
        } catch (e) {
          if (e.status === 409) version.current = null;
          setState(e.status === 409 ? "Draft changed elsewhere · autosave paused" : "Autosave failed · keep this tab open and retry with an edit");
        }
      });
    },800);
    return () => clearTimeout(timer);
  },[enabled,id,ready,draft,persisted,save,challenge]);
  async function clear() {
    await queue.current;
    if (enabled && version.current != null) await save(id,{draft:null,expectedVersion:version.current});
  }
  return {state:challenge?state.replace("Job","Challenge").replace("job","challenge"):state,clear};
}
