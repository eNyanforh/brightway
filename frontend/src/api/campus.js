import { resourceFetch } from "./read-cache";
import { ApiError } from "./auth";
const base = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");
const path = id => "/organization-workspace/" + encodeURIComponent(id) + "/campus";
async function request(pathname, method = "GET", body, signal) {
  let response;
  try {
    response = await resourceFetch(base + pathname, { method, signal, credentials: "include", cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError("Cannot reach Virtual Campus. Keep your changes and retry.");
  }
  let result;
  try { result = await response.json(); } catch { throw new ApiError("Unexpected Campus response. Reload the page.", response.status); }
  if (!response.ok || result.success !== true) throw new ApiError(result.message || "Virtual Campus is unavailable.", response.status);
  return result.data;
}
const invitations = id => path(id) + "/student-invitations";
export const campusApi = {
  material: (id, offering, lesson, file) => base + path(id) + "/degree/rooms/" + encodeURIComponent(offering) +
    "/lessons/" + encodeURIComponent(lesson) + "/files" + (file ? "/" + encodeURIComponent(file) : ""),
  degrees: signal => request("/my-campus/degrees", "GET", undefined, signal),
  degree: (id, room, signal, pages={}) => request(path(id) + "/degree" + (room ? "/rooms/" + encodeURIComponent(room) : Object.keys(pages).length ? "?" + new URLSearchParams(pages) : ""), "GET", undefined, signal),
  degreeChange: (id, kind, data) => request(path(id) + "/degree/" + kind, "POST", data),
  invitations: (id, engine, signal) => request(invitations(id) + (engine ? "?engine=" + encodeURIComponent(engine) : "/mine"), "GET", undefined, signal),
  inviteStudent: (id, engine, username) => request(invitations(id), "POST", { engine, username }),
  respondStudent: (id, row, decision) => request(invitations(id) + "/" + encodeURIComponent(row) + "/respond", "POST", { decision }),
  revokeStudent: (id, row) => request(invitations(id) + "/" + encodeURIComponent(row) + "/revoke", "POST", {}),

  workspace: (id, section, signal) => request(path(id) + "/workspace/" + encodeURIComponent(section), "GET", undefined, signal),
  members: (id, signal, cursor) => request(path(id) + "/permission-members" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), "GET", undefined, signal),
  grants: (id, signal) => request(path(id) + "/permissions", "GET", undefined, signal),
  grant: (id, member, body) => request(path(id) + "/permissions/" + encodeURIComponent(member), "PUT", body),
  history: (id, signal) => request(path(id) + "/history", "GET", undefined, signal),
  onboarding: (id, signal) => request(path(id) + "/onboarding", "GET", undefined, signal),
  saveOnboarding: (id, body) => request(path(id) + "/onboarding", "PUT", body),
  completeOnboarding: (id, body) => request(path(id) + "/onboarding/complete", "POST", body),
  enableEngine: (id, body) => request(path(id) + "/engines", "POST", body),
  read: (id, signal) => request(path(id), "GET", undefined, signal),
  setup: (id, body) => request(path(id) + "/setup", "PUT", body),
  activate: (id, expectedVersion) => request(path(id) + "/activate", "POST", { expectedVersion }),
  pause: (id, expectedVersion) => request(path(id) + "/pause", "POST", { expectedVersion }),
  resume: (id, expectedVersion) => request(path(id) + "/resume", "POST", { expectedVersion }),
  settings: (id, body) => request(path(id) + "/settings", "PATCH", body),
  announcements: (id, signal, cursor) => request(path(id) + "/announcements" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), "GET", undefined, signal),
  publish: (id, body) => request(path(id) + "/announcements", "POST", body),
  withdraw: (id, announcementId, expectedVersion) => request(path(id) + "/announcements/" + encodeURIComponent(announcementId) + "/withdraw", "POST", { expectedVersion }),
};

export function institutionalFinance(id, endpoint, query, body, signal) {
  const url = path(id) + "/institutional-finance" + endpoint;
  return body ? request(url, "POST", body, signal) : request(url + "?" + new URLSearchParams(query), "GET", undefined, signal);
}
