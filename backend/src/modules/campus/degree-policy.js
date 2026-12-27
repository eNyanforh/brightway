export function studentNumber(settings, now) {
  const year = new Intl.DateTimeFormat("en", { timeZone: settings.timezone, year: "numeric" }).format(now);
  return [settings.prefix, ...(settings.includeYear ? [year] : []), String(settings.sequence).padStart(settings.width, "0")].join("-");
}

export const overlaps = (a, b) => a.weekday === b.weekday &&
  a.startMinute < b.endMinute && b.startMinute < a.endMinute;

const transitions = {
  REGISTERED: ["ACTIVE","WITHDRAWN"],
  ACTIVE: ["DEFERRED","SUSPENDED","WITHDRAWN","TRANSFERRED","GRADUATED"],
  DEFERRED: ["ACTIVE","WITHDRAWN"],
  SUSPENDED: ["ACTIVE","WITHDRAWN"],
  GRADUATED: ["ARCHIVED"], WITHDRAWN: ["ARCHIVED"], TRANSFERRED: ["ARCHIVED"],
};
export const canTransition = (from, to) => Object.hasOwn(transitions, from) && transitions[from].includes(to);

export function createsCycle(edges, courseId, requiredId) {
  const graph = new Map();
  for (const edge of edges) {
    if (!graph.has(edge.courseId)) graph.set(edge.courseId, []);
    graph.get(edge.courseId).push(edge.requiredId);
  }
  const pending = [requiredId], seen = new Set();
  while (pending.length) {
    const id = pending.pop();
    if (id === courseId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const child of graph.get(id) || []) pending.push(child);
  }
  return false;
}
