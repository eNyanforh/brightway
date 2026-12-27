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

// Restrict external references to provider-specific content paths. No embeds,
// tracking arguments, fragments, credentials, custom ports or redirect paths.
export function approvedReference(value) {
  if (typeof value !== "string" || value.length > 500 || /\s/.test(value)) return false;
  return [
    /^https:\/\/www\.youtube\.com\/watch\?v=[a-zA-Z0-9_-]{11}$/,
    /^https:\/\/vimeo\.com\/[1-9][0-9]{4,11}$/,
    /^https:\/\/openstax\.org\/details\/books\/[a-z0-9-]+$/,
    /^https:\/\/www\.khanacademy\.org\/(?:math|science|computing|humanities)(?:\/[a-zA-Z0-9_-]+)+$/,
  ].some(pattern => pattern.test(value));
}

// One label, minimum percentage and grade-point value per line.
export function validBands(value) {
  const rows = value.trim().split(/\r?\n/);
  if (rows.length < 2 || rows.length > 30) return false;
  const labels = new Set();
  let previous = 101, points = Infinity;
  for (const line of rows) {
    const parts = line.trim().split(/\s+/);
    if (parts.length !== 3) return false;
    const [label, min, score] = parts;
    if (!/^[A-Z0-9+-]{1,10}$/.test(label) || labels.has(label) ||
        !/^\d{1,3}(\.\d{1,2})?$/.test(min) || Number(min) > 100 || Number(min) >= previous ||
        !/^\d{1,2}(\.\d{1,2})?$/.test(score) || Number(score) > points) return false;
    previous = Number(min);
    points = Number(score);
    labels.add(label);
  }
  return previous === 0;
}

export function academicClock(instant,timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(instant);
  const fields = Object.fromEntries(parts.map(p=>[p.type,p.value]));
  const date = [fields.year,fields.month,fields.day].join("-");
  return {date,weekday:new Date(date).getUTCDay() || 7,minute:Number(fields.hour)*60+Number(fields.minute)};
}

// Test both directions. A cancellation removes only its original weekly slot.
export function movedClassConflict(incoming,current,changes,events,timezone) {
  const opposite = (a,b) => (a === incoming.id) !== (b === incoming.id);
  const moves = changes.filter(c => c.start);
  return moves.some(move => {
    const from = academicClock(move.start,timezone);
    const slot = { weekday:from.weekday, startMinute:from.minute, endMinute:academicClock(move.end,timezone).minute };
    return [incoming,...current].some(row => opposite(move.offeringId,row.id) && overlaps(row,slot) &&
      !changes.some(c => c.offeringId === row.id && c.originalDate === from.date)) ||
      [...moves,...events].some(e => opposite(move.offeringId,e.offeringId) && move.start < e.end && e.start < move.end);
  });
}
