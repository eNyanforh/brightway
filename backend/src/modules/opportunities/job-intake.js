// Keep the original database stages, event history and version checks intact.
// Project only the application lifecycle at the boundary of the MVP service.
const ended = ["CLOSED", "CANCELLED", "REMOVED"];
const finalStages = ["REJECTED", "HIRED", "OFFER_DECLINED"];

function project(app, opportunity, now) {
  if (!app || opportunity?.type !== "JOB") return app;
  const closed = ended.includes(opportunity.status) || +opportunity.deadline <= +now;
  const status = ["DRAFT", "WITHDRAWN"].includes(app.status) ? app.status : closed ? "CLOSED" : "SUBMITTED";
  const result = { ...app, status };
  if (app.events) {
    result.canWithdraw = Boolean(app.submittedAt && app.status !== "WITHDRAWN" && !finalStages.includes(app.jobStage));
    result.events = app.events.filter(e => ["SUBMITTED", "WITHDRAWN"].includes(e.toStatus))
      .map(({ id, toStatus, createdAt }) => ({ id, toStatus, createdAt }));
    for (const key of ["jobStage", "feedback", "interview", "offerLetter", "recruitment"]) delete result[key];
  }
  return result;
}

export function intakeOnly(service, now) {
  const view = app => project(app, app.opportunity, now());
  for (const name of ["application", "reviewDetail", "saveApplication", "upload", "withdraw"]) {
    const original = service[name];
    service[name] = async (...args) => view(await original(...args));
  }
  for (const name of ["myApplications", "reviewList"]) {
    const original = service[name];
    service[name] = async (...args) => {
      const page = await original(...args);
      return { ...page, items: page.items.map(view) };
    };
  }
  const detail = service.detail;
  service.detail = async (...args) => {
    const row = await detail(...args);
    return { ...row, application: project(row.application, row.opportunity, now()) };
  };
  return service;
}

// Filter before pagination so archived stages cannot be inferred by querying them.
export function intakeFilter(status, now) {
  if (!status) return {};
  if (status === "WITHDRAWN") return { status };
  const active = { status: { notIn: ended }, deadline: { gt: now } };
  const job = { opportunity: { type: "JOB" }, status: { not: "WITHDRAWN" } };
  if (status === "CLOSED") return { AND: [job, { NOT: { opportunity: active } }] };
  const other = { opportunity: { type: { not: "JOB" } }, status };
  return { AND: [{ OR: status === "SUBMITTED" ? [other, { ...job, opportunity: { type: "JOB", ...active } }] : [other] }] };
}
