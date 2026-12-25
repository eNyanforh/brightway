import { useState } from "react";
import { fields } from "./jobFilters";
import { opportunitiesApi as api } from "../../api/opportunities";
import "./job-discovery.css";
export default function JobFilters({q,filters,setParams}) {
  const [list,setList] = useState(null), [busy,setBusy] = useState(false), [message,setMessage] = useState("");
  const apply = values => setParams({type:"JOB",...values});
  async function run(work) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (work) await work();
      setList(await api.searches());
      if (work) setMessage("Saved searches updated.");
    } catch(e) { setMessage(e.message); }
    finally { setBusy(false); }
  }
  const {saved,...criteria} = filters;
  return <section className="bw-op-surface bw-job-tools">
    <details open={Object.keys(filters).length > 0}>
      <summary>Job filters and sorting</summary>
      <form key={JSON.stringify(filters)} onSubmit={e=>{
        e.preventDefault();
        const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,v.trim()]).filter(([,v])=>v));
        if (values.currency) values.currency = values.currency.toUpperCase();
        apply({...values,...(q ? {q} : {})});
      }}>
        <div className="bw-job-fields">{fields.map(([key,label,kind])=><label key={key}>{label}
          {typeof kind === "object" ? <select name={key} defaultValue={filters[key] || ""}><option value="">{key==="sort" ? "Default" : "Any"}</option>
            {Object.entries(kind).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select> :
            <input name={key} type={kind || "text"} defaultValue={filters[key] || ""} min={kind==="number"?0:undefined} step="any" maxLength={key==="currency"?3:100}/>}
        </label>)}</div>
        <label><input type="checkbox" name="saved" value="true" defaultChecked={Boolean(saved)}/> Saved jobs only</label>
        <div className="bw-op-actions"><button className="bw-op-primary">Apply filters</button>
          <button className="bw-op-secondary" type="button" onClick={e=>{e.currentTarget.form.reset();apply({});}}>Clear filters</button></div>
      </form>
    </details>
    <details onToggle={e=>{if(e.currentTarget.open && !list) void run();}}>
      <summary>Saved searches and job alerts</summary>
      {saved ? <p>Clear “Saved jobs only” to create a search.</p> : <form onSubmit={e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        void run(()=>api.saveSearch({name:data.get("name"),alerts:data.has("alerts"),filters:{...criteria,...(q?{q}:{})}}));
      }}>
        <p>Save the currently applied search. Alerts appear in BrightWay when a matching job is published.</p>
        <label>Search name <input required maxLength={80} name="name"/></label>
        <label><input type="checkbox" name="alerts"/> In-app alerts</label>
        <button className="bw-op-secondary" disabled={busy}>Save search</button>
      </form>}
      <p role="status">{busy ? "Updating searches…" : message}</p>
      {list?.length===0 && <p>No saved job searches yet.</p>}
      {list?.map(s=><div key={s.id} className="bw-op-actions">
        <button className="bw-op-secondary" onClick={()=>apply(s.filters)}>{s.name}</button>
        <label><input type="checkbox" checked={s.alerts} disabled={busy} onChange={()=>void run(()=>api.changeSearch(s,!s.alerts))}/> Alerts for {s.name}</label>
        <button className="bw-op-secondary" disabled={busy} onClick={()=>{if(window.confirm("Delete this search and stop alerts?")) void run(()=>api.changeSearch(s,null));}}>Delete</button>
      </div>)}
    </details>
  </section>;
}
