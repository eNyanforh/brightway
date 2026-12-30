import { ApiError } from "./auth";
const base = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");
async function request(path, { method = "GET", body, signal, file } = {}) {
  let response;
  try { response = await fetch(base + path, { credentials: "include", cache: "no-store", signal, method,
    ...(file ? { headers: { "Content-Type": file.type }, body: file } : body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) }); }
  catch (error) { if (signal?.aborted) throw error; throw new ApiError("Unable to reach BrightWay. Your changes are still here."); }
  let result;
  try { result = await response.json(); } catch { throw new ApiError("BrightWay returned an unexpected response.", response.status); }
  if (!response.ok || result?.success !== true) throw new ApiError(result?.message || "Opportunities could not be loaded.", response.status);
  return result.data;
}
const query = params => { const clean = Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== "" && v !== null)); return "?" + new URLSearchParams(clean); };
const org = id => "/organization-workspace/" + encodeURIComponent(id);
const app = id => "/applications/me/" + encodeURIComponent(id);
async function list(path, signal) {
  const data = await request(path, { signal });
  if (!Array.isArray(data?.items)) throw new ApiError("BrightWay could not load this list. Try again shortly.");
  return data;
}
const entries=(id,host)=>(host?org(host):"")+"/opportunities/"+encodeURIComponent(id)+"/entries";
export const opportunitiesApi = {
  entries:(id,host,filters,signal)=>request(entries(id,host)+query(filters),{signal}),
  changeEntry:(id,host,body)=>request(entries(id,host),{method:"POST",body}),
  myEntries:signal=>request("/challenge-entries",{signal}),
  entryUpload:(id,params,file,progress)=>new Promise((resolve,reject)=>{
    if(!file.size || file.size>5*1024*1024) return reject(new ApiError("Choose a nonempty file up to 5 MiB."));
    const xhr=new XMLHttpRequest();
    xhr.open("POST",base+entries(id)+"/files"+query(params));
    xhr.withCredentials=true;
    xhr.responseType="json";
    xhr.timeout=120000;
    xhr.upload.onprogress=event=>{if(event.lengthComputable)progress(Math.floor(event.loaded*100/event.total));};
    xhr.onload=()=>xhr.status<300&&xhr.response?.success===true ? resolve(xhr.response.data) : reject(new ApiError(xhr.response?.message||"Upload could not be confirmed.",xhr.status));
    xhr.onerror=xhr.onabort=xhr.ontimeout=()=>reject(new ApiError("Upload interrupted. Check saved attachments before retrying."));
    progress(0);
    xhr.send(file);
  }),
  entryFile:(id,host,file)=>base+entries(id,host)+"/files/"+encodeURIComponent(file),
  browse: (params, signal) => list("/opportunities" + query(params), signal),
  detail: (id, signal) => request("/opportunities/" + encodeURIComponent(id), { signal }),
  setSaved: (id, saved, signal) => request("/opportunities/" + encodeURIComponent(id) + "/save", { method: "PUT", body: { saved }, signal }),
  mine: (cursor, signal) => list("/applications/me" + query({ cursor }), signal),
  jobInbox: (host,cursor) => list((host ? org(host) : "") + "/job-conversations" + query({cursor})),
  jobContact: (id, host, body) => request((host ? org(host) + "/applications/" + encodeURIComponent(id) : app(id)) + "/contact", { method:"POST", body }),
  application: (id, signal) => request(app(id), { signal }),
  acceptCompetition:(id,body,signal)=>request(app(id)+"/competition-consent",{method:"POST",body,signal}),
  save: (id, body, signal) => request("/opportunities/" + encodeURIComponent(id) + "/application", { method: "PUT", body, signal }),
  confirmScholarshipInterview: (id, expectedVersion, signal) =>
    request(app(id) + "/interview-confirmation", { method: "POST", body: { expectedVersion }, signal }),
  respondToOffer: (id, body, signal) => request(app(id) + "/offer", { method: "POST", body, signal }),
  manageAward: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/award", { method: "POST", body, signal }),
  withdraw: (id, expectedVersion, signal) => request(app(id) + "/withdraw", { method: "POST", body: { expectedVersion }, signal }),
  upload: (id, params, file, signal) => request(app(id) + "/files" + query(params), { method: "POST", file, signal }),
  filesUrl: (applicationId, fileId, organizationId) => base + (organizationId ? org(organizationId) + "/applications/" + encodeURIComponent(applicationId) : app(applicationId)) + "/files/" + encodeURIComponent(fileId),
  list: (id, cursor, signal) => list(org(id) + "/opportunities" + query({ cursor }), signal),
  hiringList: (oid,id,filters,signal) => request(oid ? org(oid)+"/hiring"+query(filters) : app(id)+"/hiring", { signal }),
  hiringAction: (oid,id,body) => request((oid?org(oid):"")+app(id)+"/hiring",{method:"POST",body}),
  hiringFile: (oid,id,doc,calendar=false) => base+(oid?org(oid):"")+app(id)+(calendar?"/calendar/":"/hiring/")+encodeURIComponent(doc),
  applicationProfile: () => request("/job-application-profile"),
  searches: () => request("/job-searches"),
  saveSearch: body => request("/job-searches", { method: "POST", body }),
  changeSearch: (search, alerts) => request("/job-searches/" + encodeURIComponent(search.id), { method: "PUT", body: { alerts, expectedVersion: search.version } }),
  competitionBuffer:(id,body)=>request(org(id)+"/competition-buffer",body?{method:"PUT",body}:{}),
  competition:(id,key,body,before)=>request(org(id)+"/competitions/"+encodeURIComponent(key)+(before ? "?before="+encodeURIComponent(before) : ""),body?{method:"POST",body}:{}),
  jobDraft: (id, body) => request(org(id) + "/job-editor-draft", body ? {method:"PUT",body} : {}),
  getScholarshipDraft: (id, signal) => request(org(id) + "/scholarship-editor-draft", { signal }),
  saveScholarshipDraft: (id, draft, signal) => request(org(id) + "/scholarship-editor-draft", { method: "PUT", body: { draft }, signal }),
  deleteScholarshipDraft: (id, signal) => request(org(id) + "/scholarship-editor-draft", { method: "DELETE", signal }),
  create: (id, body, signal) => request(org(id) + "/opportunities", { method: "POST", body, signal }),
  uploadChallengeAsset: (id, kind, file, signal) =>
    request(org(id) + "/challenge-assets" + query({ kind }), { method: "POST", file, signal }),
  challengeAssetUrl: id => base + "/opportunities/challenge-assets/" + encodeURIComponent(id),
  collaboratorSearch: (organizationId, q, signal) =>
    request(org(organizationId) + "/challenge-collaborator-search" + query({ q }), { signal }),
  collaboratorInvitations: (organizationId, signal) =>
    request(org(organizationId) + "/challenge-collaborations", { signal }),
  respondCollaboration: (organizationId, opportunityId, decision, signal) =>
    request(org(organizationId) + "/challenge-collaborations/" + encodeURIComponent(opportunityId),
      { method: "PUT", body: { decision }, signal }),
  edit: (id, opportunityId, body, signal) => request(org(id) + "/opportunities/" + encodeURIComponent(opportunityId), { method: "PATCH", body, signal }),
  status: (id, opportunityId, body, signal) => request(org(id) + "/opportunities/" + encodeURIComponent(opportunityId) + "/status", { method: "PUT", body, signal }),
  vacancies: (id, cursor, signal) => list(org(id) + "/recruitment" + query({ cursor }), signal),
  recruitmentBoard: (id, job, signal) => request(org(id) + "/recruitment/" + encodeURIComponent(job), { signal }),
  saveJobTeam: (id, job, body, signal) => request(org(id) + "/recruitment/" + encodeURIComponent(job), { method: "PUT", body, signal }),
  jobAction: (id, application, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(application) + "/recruitment", { method: "POST", body, signal }),
  reviews: (id, params, signal) => list(org(id) + "/applications" + query(params), signal),
  review: (id, applicationId, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId), { signal }),
  scholarships: (id, cursor, signal) => list(org(id) + "/scholarships" + query({ cursor }), signal),
  scholarshipRanking: (id, opportunityId, offset, signal, stage) => list(org(id) + "/scholarships/" + encodeURIComponent(opportunityId) + "/selection" + query({ offset, stage }), signal),
  assignScholarshipReviewers: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/reviewers", { method: "PUT", body, signal }),
  assessScholarship: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/assessment", { method: "PUT", body, signal }),
  decide: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/status", { method: "PUT", body, signal }),
};
