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
