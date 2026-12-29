const destinations = new Set(["/profile", "/security", "/admin/credentials", "/explore", "/network", "/opportunities", "/learning", "/superadmin"]);
const uuid = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}";
const applicationQueue = new RegExp(`^/organization-workspace/${uuid}/applications$`);
const notificationTarget = new RegExp(`^[?](challenge|review|vacancy|hiring|hiringJob)=${uuid}$`);
const campusTarget = new RegExp(`^[?]view=(?:guardians|campus(?:&campus=${uuid})?)$`);
const detail = new RegExp(`^/(opportunities|applications)/${uuid}$`, "i");

export function authDestination(requested, search = "") {
  if (typeof requested !== "string") return "/explore";
  if (!import.meta.env.PROD && requested === "/learning" && typeof search === "string" && campusTarget.test(search)) {
    return requested + search;
  }
  if (applicationQueue.test(requested)) {
    return typeof search === "string" && notificationTarget.test(search) ? requested + search : requested;
  }
  if (requested === "/opportunities" && typeof search === "string" && /^\?type=(JOB|SCHOLARSHIP|CHALLENGE)$/.test(search)) return requested + search;
  if (detail.test(requested)) return requested;
  if (requested === "/management" || requested?.startsWith("/superadmin/")) return "/superadmin";
  return destinations.has(requested) ? requested : "/explore";
}
