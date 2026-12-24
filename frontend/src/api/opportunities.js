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
export const opportunitiesApi = {
  browse: (params, signal) => list("/opportunities" + query(params), signal),
  detail: (id, signal) => request("/opportunities/" + encodeURIComponent(id), { signal }),
  setSaved: (id, saved, signal) => request("/opportunities/" + encodeURIComponent(id) + "/save", { method: "PUT", body: { saved }, signal }),
  mine: (cursor, signal) => list("/applications/me" + query({ cursor }), signal),
  application: (id, signal) => request(app(id), { signal }),
  save: (id, body, signal) => request("/opportunities/" + encodeURIComponent(id) + "/application", { method: "PUT", body, signal }),
  withdraw: (id, expectedVersion, signal) => request(app(id) + "/withdraw", { method: "POST", body: { expectedVersion }, signal }),
  upload: (id, params, file, signal) => request(app(id) + "/files" + query(params), { method: "POST", file, signal }),
  filesUrl: (applicationId, fileId, organizationId) => base + (organizationId ? org(organizationId) + "/applications/" + encodeURIComponent(applicationId) : app(applicationId)) + "/files/" + encodeURIComponent(fileId),
  list: (id, cursor, signal) => list(org(id) + "/opportunities" + query({ cursor }), signal),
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
  reviews: (id, params, signal) => list(org(id) + "/applications" + query(params), signal),
  review: (id, applicationId, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId), { signal }),
  scholarships: (id, cursor, signal) => list(org(id) + "/scholarships" + query({ cursor }), signal),
  scholarshipRanking: (id, opportunityId, offset, signal) => list(org(id) + "/scholarships/" + encodeURIComponent(opportunityId) + "/selection" + query({ offset }), signal),
  assignScholarshipReviewers: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/reviewers", { method: "PUT", body, signal }),
  assessScholarship: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/assessment", { method: "PUT", body, signal }),
  scholarshipOwnerCommand: (applicationId, body, signal) => request(app(applicationId) + "/scholarship-workflow", { method: "POST", body, signal }),
  scholarshipAdminCommand: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/scholarship-workflow", { method: "POST", body, signal }),
  scholarshipReferences: (cursor, signal) => list("/scholarship-references" + query({ cursor }), signal),
  scholarshipReferenceResponse: (id, body, signal) => request("/scholarship-references/" + encodeURIComponent(id) + "/respond", { method: "POST", body, signal }),
  decide: (id, applicationId, body, signal) => request(org(id) + "/applications/" + encodeURIComponent(applicationId) + "/status", { method: "PUT", body, signal }),
};
