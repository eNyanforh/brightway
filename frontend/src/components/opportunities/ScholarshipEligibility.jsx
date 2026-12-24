import { scholarshipCriteria, screeningIssues } from "../../../../shared/scholarship-selection.mjs";

const labels = { MEETS: "I meet this", DOES_NOT_MEET: "I do not meet this", UNSURE: "Not sure" };
export default function ScholarshipEligibility({ details, declarations = {}, screening, readOnly, disabled, onChange }) {
  const criteria = screening || scholarshipCriteria(details);
  if (!criteria.length) return null;
  const issues = readOnly ? [] : screeningIssues(criteria, declarations);
  return <section className="bw-op-surface bw-scholarship-eligibility"><h3>Eligibility checklist</h3>
    <p>{readOnly ? "Applicant declarations are not verified eligibility findings." : "Answer honestly. Required criteria must be met; preferred criteria do not block submission. Unsure answers need reviewer confirmation."}</p>
    {criteria.map(c => <div key={c.id} className="bw-scholarship-check"><div><strong>{c.label}</strong> <span className="bw-op-status">{c.priority === "REQUIRED" ? "Required" : "Preferred"}</span><p>{c.description}</p></div>
      {readOnly ? <p>{labels[c.declaration || declarations[c.id]] || "Not recorded"}</p> :
        <label>Does your application meet this criterion?<select aria-label={c.label + ": " + c.description} value={declarations[c.id] || ""} disabled={disabled} onChange={e => onChange(c.id, e.target.value)}><option value="">Choose an answer</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
    </div>)}
    {!readOnly && <p role="status">{issues.length ? issues[0] : "Declarations complete. The organization will verify the evidence during review."}</p>}
  </section>;
}
