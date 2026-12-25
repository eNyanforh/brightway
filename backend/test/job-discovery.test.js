import { test } from "node:test";
import assert from "node:assert/strict";
import { browseInput, searchInput } from "../src/modules/opportunities/opportunity.schema.js";
import { jobCriteria, jobIssue } from "../../shared/job-eligibility.mjs";
import { opportunityPublicationIssues } from "../../shared/opportunity-readiness.mjs";

test("job filters validate pay units, temporal bounds and saved-search scope", () => {
  const query = {type:"JOB",minPay:"20",maxPay:"45",currency:"LRD",period:"HOUR"};
  assert.equal(browseInput.parse(query).minPay,20);
  for (const invalid of [{period:undefined},{minPay:"46"},{type:"EVENT"},{deadlineBy:"2030-02-29"},{postedDays:0}])
    assert.equal(browseInput.safeParse({...query,...invalid}).success,false);
  assert.equal(searchInput.safeParse({name:"New jobs",alerts:true,filters:{saved:"true"}}).success,false);
});

test("declarations distinguish missing, uncertain, unmet and preferred evidence without profile inference", () => {
  const criteria = jobCriteria({requiredSkills:["Stata"],preferredQuestions:["Travel?"],proficiency:[{language:"English",level:"B2",preferred:true}]});
  assert.equal(criteria.length,3);
  assert.equal(criteria.filter(c=>c.required).length,1);
  assert.equal(jobIssue(criteria,{},false),undefined);
  assert.match(jobIssue(criteria,{},true),/mandatory/);
  assert.match(jobIssue(criteria,{skill0:"DOES_NOT_MEET"},true),/unmet/);
  assert.match(jobIssue(criteria,{obsolete:"MEETS"},false),/updated/);
  assert.equal(jobIssue(criteria,{skill0:"UNSURE",preferredQuestion0:"DOES_NOT_MEET"},true),undefined);
});

test("published job terms reject repeated workplaces and contradictory qualifications", () => {
  const details = {country:"Liberia",city:"Monrovia",moreLocations:[{country:"Liberia",city:"monrovia"}],
    requiredSkills:["Stata"],preferredSkills:["stata"]};
  const issues = opportunityPublicationIssues({type:"JOB",details});
  assert.ok(issues.some(s=>s.includes("repeated locations")));
  assert.ok(issues.some(s=>s.includes("overlap")));
});

test("studio publication checks compensation and optional upload consistency", () => {
  const job = { type:"JOB", jobDetails:{ type:"FULL_TIME", compensationType:"UNPAID" },
    details:{eligibilityVersion:1, negotiable:true, cvStatus:"optional"} };
  const issues = opportunityPublicationIssues(job);
  assert.ok(issues.some(s=>s.includes("negotiable pay")));
  assert.ok(issues.some(s=>s.includes("optional upload")));
});
