export function jobCriteria(d = {}) {
  const result = [];
  const add = (key, label, items, required = true) =>
    items?.forEach((item, index) => {
      if (item?.trim()) result.push({ id: key + index, label: label + item.trim(), required });
    });
  if (d.education && d.education !== "NO_FORMAL_EDUCATION") add("education", "Education · ", [d.education.replaceAll("_", " ")]);
  if (d.experienceMonths > 0) add("experience", "Experience · ", [d.experienceMonths + " months or more"]);
  if (d.fieldsOfStudy?.length) add("field", "Field of study · ", [d.fieldsOfStudy.join(" or ")]);
  if (d.eligibleCountries?.length && d.locationScope !== "WORLDWIDE") add("country", "Eligible location · ", [d.eligibleCountries.join(" or ")]);
  add("qualification", "", d.requiredQualifications);
  add("skill", "Skill · ", d.requiredSkills);
  add("cert", "Certification · ", d.certifications);
  add("language", "Language · ", d.languages);
  d.proficiency?.forEach(({language,level,preferred},index) =>
    add("level"+index+"_", "Language · ", [language+" ("+level+")"], !preferred));
  add("question", "", d.eligibilityQuestions);
  add("preferredQualification", "", d.preferredQualifications, false);
  add("preferredSkill", "Skill · ", d.preferredSkills, false);
  add("preferredQuestion", "", d.preferredQuestions, false);
  return result;
}
export function jobIssue(criteria, answers, submit) {
  const ids = new Set(criteria.map(c => c.id));
  if (Object.keys(answers).some(key => !ids.has(key))) return "Review the updated job requirements.";
  if (submit && criteria.some(c => c.required && !answers[c.id])) return "Answer all mandatory eligibility questions. Choose unsure if verification is needed.";
  if (submit && criteria.some(c => c.required && answers[c.id] === "DOES_NOT_MEET")) return "You indicated a mandatory requirement is unmet. Review your answers before applying.";
}
