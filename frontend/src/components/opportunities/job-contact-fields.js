export const blankContact = { name:"", email:"", phone:"", preferred:"" };
export function contactFields(record) {
  return Object.fromEntries(Object.keys(blankContact).map(key => [key, record?.[key] || ""]));
}

