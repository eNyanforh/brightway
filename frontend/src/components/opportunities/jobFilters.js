import { JOB_TYPES, JOB_SALARY_PERIODS } from "../../../../shared/opportunities.mjs";
const choices = list => Object.fromEntries(list.split(" ").map(k=>[k,k.replaceAll("_"," ").toLowerCase()]));
export const fields = [
  ["category","Category"],["specialization","Specialization"],["organization","Organization"],
  ["country","Country"],["region","County, state or region"],["city","City"],
  ["mode","Work arrangement",{REMOTE:"Remote",HYBRID:"Hybrid",IN_PERSON:"On-site"}],
  ["employment","Employment type",JOB_TYPES],
  ["experience","Experience",choices("NO_EXPERIENCE ENTRY JUNIOR MID SENIOR MANAGER EXECUTIVE")],
  ["education","Education",choices("NO_FORMAL_EDUCATION PRIMARY JUNIOR_HIGH HIGH_SCHOOL TVET CERTIFICATE DIPLOMA ASSOCIATE BACHELORS MASTERS DOCTORATE")],
  ["minPay","Minimum pay","number"],["maxPay","Maximum pay","number"],
  ["currency","Currency (USD, LRD, etc.)"],["period","Pay period",JOB_SALARY_PERIODS],
  ["postedDays","Posted within",{1:"24 hours",7:"7 days",14:"14 days",30:"30 days"}],
  ["deadlineBy","Deadline by (UTC)","date"],["sort","Sort by",{relevance:"Relevance",newest:"Newest",deadline:"Closing soon"}],
];
export function jobParams(params) {
  return Object.fromEntries([...fields.map(([k])=>k),"saved"].filter(k=>params.get(k)).map(k=>[k,params.get(k)]));
}
