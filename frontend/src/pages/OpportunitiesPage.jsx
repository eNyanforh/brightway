import { MyEntries } from "../components/opportunities/Participation";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { OPPORTUNITY_TYPES } from "../../../shared/opportunities.mjs";
import NavigationIcon from "../components/layout/NavigationIcon";
import OpportunityBrowser from "../components/opportunities/OpportunityBrowser";
import { jobParams } from "../components/opportunities/jobFilters";
import JobFilters from "../components/opportunities/JobFilters";
import MyApplications from "../components/opportunities/MyApplications";
export default function OpportunitiesPage() {
  const { account } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = ["applications","saved"].includes(params.get("view")) ? params.get("view") : "discover";
  const type = Object.hasOwn(OPPORTUNITY_TYPES, params.get("type")) ? params.get("type") : "";
  const filters = type === "JOB" ? jobParams(params) : {};
  if (tab === "saved") filters.saved = "true";
  if (type === "CHALLENGE" && params.get("hostId")) filters.hostId = params.get("hostId");
  const q = (params.get("q") || "").slice(0, 80);
  return <section className="bw-op-page">
    <header className="bw-op-hero"><h1>Opportunities that move you forward.</h1><p className="bw-op-intro">Find work, fund your education, take on a challenge, or join an event. Apply right here on BrightWay.</p></header>
    <nav className="bw-op-tabs" aria-label="Opportunity views">{[["discover", "Discover"], ["applications", "My applications"], ["saved","Saved opportunities"]].map(([value, label]) => <button key={value} type="button" aria-pressed={tab === value} onClick={() => setParams(value === "discover" ? {} : {view:value})}>{label}</button>)}</nav>
    {tab === "applications" ? <><MyEntries key={"entries"+account.id}/><MyApplications key={account.id} /></> : <>
      <form className="bw-op-search" role="search" aria-label="Search opportunities" onSubmit={e => { e.preventDefault(); const value = new FormData(e.currentTarget).get("q"); setParams({ ...(tab==="saved"?{view:tab}:{}), ...filters, ...(type ? { type } : {}), ...(value ? { q: value } : {}) }); }}><NavigationIcon name="search" size={20} /><input key={q} type="search" name="q" maxLength={80} defaultValue={q} aria-label="Search opportunities" placeholder="Title, skill, organization, or location" /><button type="submit" className="bw-op-primary">Search</button></form>
      <nav className="bw-op-filters" aria-label="Opportunity types">{[["", "All opportunities"], ...Object.entries(OPPORTUNITY_TYPES).map(([k, v]) => [k, v.plural])].map(([value, label]) => <button key={value} type="button" aria-pressed={type === value} onClick={() => setParams({ ...(tab==="saved"?{view:tab}:{}), ...(value ? { type: value } : {}), ...(q ? { q } : {}) })}>{label}</button>)}</nav>
      {type === "JOB" && <JobFilters key={account.id} q={q} filters={filters} setParams={setParams}/>}
      <OpportunityBrowser filters={JSON.stringify(filters)} key={`${account.id}:${q}:${type}`} q={q} type={type} />
    </>}
  </section>;
}
