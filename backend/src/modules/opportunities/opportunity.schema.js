import {competitionDetails,distribution} from "./competition-schema.js";
import { jobLabels, jobRoles } from "../../../../shared/job-pipeline.mjs";
import { z } from "zod";
import { OPPORTUNITY_TYPES, QUESTION_TYPES, JOB_TYPES, JOB_COMPENSATION_TYPES, JOB_SALARY_PERIODS } from "../../../../shared/opportunities.mjs";
import { CHALLENGE_COVER_IMAGES, CHALLENGE_TOPIC_OPTIONS, DEFAULT_CHALLENGE_COVER, MAX_CHALLENGE_TOPICS, CHALLENGE_PRIZE_TYPES, CHALLENGE_PRIZE_CURRENCIES, CHALLENGE_MEDIA_KINDS, MAX_CHALLENGE_SPONSORS, MAX_CHALLENGE_COLLABORATORS, MAX_CHALLENGE_PRIZES } from "../../../../shared/challenges.mjs";
import { fail } from "../network/network.schema.js";
import { CHALLENGE_POST_TYPES, MAX_CHALLENGE_POST_TYPES, countChallengeWords } from "../../../../shared/challenge-submissions.mjs";

export const identifier = z.uuid();
export const version = z.number().int().min(0).max(2147483646);
const text = max => z.string().trim().max(max).refine(v => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v));
const question = z.strictObject({
  id: identifier, label: text(300).min(3), type: z.enum(Object.keys(QUESTION_TYPES)), required: z.boolean(),
  options: z.array(text(150).min(1)).max(12).default([]),
  wordLimit: z.number().int().min(10).max(1000).optional(),
}).superRefine((q, ctx) => {
  const choice = ["SINGLE_CHOICE", "MULTIPLE_CHOICE"].includes(q.type);
  if (choice ? q.options.length < 2 || new Set(q.options).size !== q.options.length : q.options.length !== 0)
    ctx.addIssue({ code: "custom", message: "Choice questions need 2–12 different options; other questions have no options." });
});
// Structured prizes use different required fields for each award category.
// The legacy {type, description} shape remains accepted so existing drafts
// and published Challenges can still be edited without losing their rewards.
const typedPrize = z.discriminatedUnion("type", [
  z.strictObject({ ...distribution, type: z.literal("CASH"), amount: z.number().positive().max(1000000000),
    currency: z.enum(Object.keys(CHALLENGE_PRIZE_CURRENCIES)) }),
  z.strictObject({ ...distribution, type: z.literal("SCHOLARSHIP"), coverage: text(120).min(2),
    institution: text(120).default("") }),
  z.strictObject({ ...distribution, type: z.literal("CERTIFICATE"), title: text(120).min(2),
    issuer: text(120).default("") }),
  z.strictObject({ ...distribution, type: z.literal("MENTORSHIP"), focus: text(120).min(2),
    sessions: z.number().int().min(1).max(1000) }),
  z.strictObject({ ...distribution, type: z.literal("EQUIPMENT"), item: text(120).min(2),
    quantity: z.number().int().min(1).max(100000) }),
  z.strictObject({ ...distribution, type: z.literal("INTERNSHIP"), role: text(120).min(2),
    duration: text(80).min(2) }),
  z.strictObject({ ...distribution, type: z.enum(["OTHER","SPONSORSHIP","TRAINING"]), title: text(120).min(2),
    details: text(120).min(2) }),
]);
const legacyPrize = z.strictObject({
  type: z.enum(Object.keys(CHALLENGE_PRIZE_TYPES)), description: text(120).min(1),
});
const postRequirement = z.discriminatedUnion("type", [
  z.strictObject({ id: identifier, type: z.literal("VIDEO_POST"),
    minDurationSeconds: z.number().int().min(1).max(3600),
    maxDurationSeconds: z.number().int().min(1).max(3600),
  }).refine(v => v.minDurationSeconds <= v.maxDurationSeconds),
  z.strictObject({ id: identifier, type: z.literal("CAPTION"),
    minWords: z.number().int().min(1).max(1000), maxWords: z.number().int().min(1).max(1000),
  }).refine(v => v.minWords <= v.maxWords),
  z.strictObject({ id: identifier, type: z.literal("PHOTO_POST"),
    minImages: z.number().int().min(1).max(4), maxImages: z.number().int().min(1).max(4),
  }).refine(v => v.minImages <= v.maxImages),
  z.strictObject({ id: identifier, type: z.literal("DOCUMENT_POST"),
    maxPages: z.number().int().min(1).max(100),
  }),
]);
const jobDetailsInput = z.strictObject({
  type: z.enum(Object.keys(JOB_TYPES)),
  compensationType: z.enum(Object.keys(JOB_COMPENSATION_TYPES)),
  salaryMin: z.number().min(0).max(1000000000).nullable(),
  salaryMax: z.number().min(0).max(1000000000).nullable(),
  salaryCurrency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  salaryPeriod: z.enum(Object.keys(JOB_SALARY_PERIODS)).nullable(),
}).superRefine((value, context) => {
  const amountProvided = value.salaryMin !== null || value.salaryMax !== null;
  if (amountProvided && (!["PAID", "STIPEND"].includes(value.compensationType) ||
      value.salaryMin === null || value.salaryMax === null ||
      !value.salaryCurrency || !value.salaryPeriod || value.salaryMin > value.salaryMax)) {
    context.addIssue({ code: "custom", message: "Enter a complete, valid salary range with currency and pay period." });
  }
});

const detailString = text(500).optional();
const detailNumber = z.number().finite().min(0).max(1000000000).nullable().optional();
const detailDate = z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).optional();
const detailList = z.array(text(300).min(1)).max(60).optional();
const jobDetailsExtended = z.strictObject({
  proficiency: z.array(z.strictObject({ language: text(80).min(1), level: z.enum(["A1","A2","B1","B2","C1","C2"]), preferred: z.boolean() })).max(20).optional(),
  eligibilityVersion: z.literal(1).optional(), specialization: detailString,
  contractMonths: z.number().int().min(1).max(1200).nullish(),
  moreLocations: z.array(z.strictObject({ country: text(100).min(1), region: text(100), city: text(100).min(1) })).max(10).optional(),
  eligibilityQuestions: detailList, preferredQuestions: detailList,
  category: detailString, categories: detailList, jobTypes: z.array(z.enum(Object.keys(JOB_TYPES))).max(8).optional(),
  experienceLevel: detailString, experienceLevels: detailList, vacancies: z.number().int().positive().max(1000000).nullish(),
  startDate: detailDate, country: detailString, region: detailString, city: detailString, address: detailString,
  locationScope: z.enum(["WORLDWIDE", "SPECIFIC"]).optional(), eligibleCountries: detailList,

  negotiable: z.boolean().optional(), amountMode: z.enum(["FIXED", "RANGE"]).optional(),
  benefits: detailList, education: detailString, experienceMonths: detailNumber,
  fieldsOfStudy: detailList, requiredSkills: detailList, preferredSkills: detailList,
  certifications: detailList, languages: detailList, responsibilities: detailList,
  requiredQualifications: detailList, preferredQualifications: detailList,
  requireCv: z.boolean().optional(), requireCoverLetter: z.boolean().optional(),
  requirePortfolio: z.boolean().optional(),
  cvStatus: z.enum(["required", "optional", "none"]).optional(),
  coverLetterStatus: z.enum(["required", "optional", "none"]).optional(),
  portfolioStatus: z.enum(["required", "optional", "none"]).optional(), additionalDocuments: detailList,
  applicationLimit: detailNumber, recruitmentStages: detailList, hiringDate: detailDate,
});
const scholarshipDetailsExtended = z.strictObject({
  category: detailString, academicLevels: detailList, fieldsOfStudy: detailList,
  shortSummary: text(160).optional(), targetDiscipline: detailString,
  awardDuration: z.enum(["ONE_TIME", "SEMESTER", "RENEWABLE"]).optional(), renewalConditions: detailString,
  eligibilityPriority: z.record(z.string(), z.enum(["REQUIRED", "PREFERRED"])).optional(),
  targetGender: z.enum(["ALL", "WOMEN", "MEN", "OTHER"]).optional(),
  reviewStartDate: detailDate, reviewEndDate: detailDate, interviewDate: detailDate, applicationLimit: detailNumber,
  deadlineTimezone: z.string().max(64).refine(zone => { try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); return true; } catch { return false; } }, "Select a valid timezone.").optional(),
  selectionMethod: z.enum(["SINGLE_REVIEWER", "COMMITTEE", "SCORING_RUBRIC"]).optional(),
  scoringRubric: z.array(z.strictObject({
    id: identifier, label: text(120), weight: z.number().int().min(0).max(100),
  })).max(10).optional(),
  awardsAvailable: detailNumber, fundingType: detailString, currency: z.enum(["", "USD", "LRD", "EUR", "GBP"]).optional(),
  value: detailNumber, fundingMonths: detailNumber, tuitionPercent: z.number().min(0).max(100).nullable().optional(),
  livingAllowance: z.boolean().optional(), accommodation: z.boolean().optional(), travelSupport: z.boolean().optional(),
  healthInsurance: z.boolean().optional(), learningMaterials: z.boolean().optional(),
  livingAllowanceAmount: detailNumber, benefits: detailList,
  studyCountry: detailString, studyRegion: detailString, institution: detailString,
  programs: detailList, programMonths: detailNumber, intake: detailDate,
  eligibleCountries: detailList, education: detailString, minAge: detailNumber, maxAge: detailNumber,
  academicPerformance: detailString, workExperienceRequired: z.boolean().optional(), experienceMonths: detailNumber,
  languages: detailList, financialNeedRequired: z.boolean().optional(),
  eligibilityCriteria: detailList, openingDate: detailDate, announcementDate: detailDate,
  requireTranscript: z.boolean().optional(), requireStatement: z.boolean().optional(),
  requireRecommendation: z.boolean().optional(), requireResearchProposal: z.boolean().optional(),
  requireCv: z.boolean().optional(), requireAdmission: z.boolean().optional(),
  additionalDocuments: detailList, selectionCriteria: detailList, selectionStages: detailList,
}).superRefine((data, ctx) => {
  if (data.minAge != null && data.maxAge != null && data.minAge > data.maxAge)
    ctx.addIssue({ code: "custom", message: "Minimum eligible age must not exceed maximum age." });
  if (data.awardsAvailable != null && (!Number.isInteger(data.awardsAvailable) || data.awardsAvailable < 1))
    ctx.addIssue({ code: "custom", message: "Number of scholarships must be a positive whole number." });
  if (data.applicationLimit != null && (!Number.isInteger(data.applicationLimit) || data.applicationLimit < 1))
    ctx.addIssue({ code: "custom", message: "Maximum applicants must be a positive whole number." });
  if (data.fundingType && !["FULLY_FUNDED", "PARTIALLY_FUNDED", "FIXED_AMOUNT", "TUITION_WAIVER", "STIPEND", "OTHER"].includes(data.fundingType))
    ctx.addIssue({ code: "custom", message: "Choose a valid scholarship funding type." });
});
const opportunityDetails = z.union([jobDetailsExtended, scholarshipDetailsExtended, competitionDetails]).default({});

export const scholarshipEditorDraftInput = z.strictObject({
  draft: z.object({
    type: z.literal("SCHOLARSHIP"),
    title: z.string().max(160), description: z.string().max(12000),
    location: z.string().max(180), details: z.record(z.string(), z.unknown()),
    questions: z.array(z.unknown()).max(20),
  }).passthrough().refine(value => JSON.stringify(value).length <= 65536,
    "Scholarship draft is too large."),
});

export const opportunityInput = z.strictObject({
  type: z.enum(Object.keys(OPPORTUNITY_TYPES)), title: text(160).min(3), description: text(12000).min(30),
  location: text(180).min(2), workMode: z.enum(["IN_PERSON", "REMOTE", "HYBRID"]),
  jobDetails: jobDetailsInput.nullish().transform(value => value ?? null),
  details: opportunityDetails,
  prize: text(120).nullish().transform(value => value ?? ""),
  prizes: z.array(z.union([typedPrize, legacyPrize])).max(MAX_CHALLENGE_PRIZES).default([]),
  postRequirements: z.array(postRequirement).max(MAX_CHALLENGE_POST_TYPES)
    .refine(rows => new Set(rows.map(row => row.type)).size === rows.length &&
      new Set(rows.map(row => row.id)).size === rows.length,
      "Choose each post type only once.").default([]),
  sponsorLogoIds: z.array(identifier).max(MAX_CHALLENGE_SPONSORS)
    .refine(ids => new Set(ids).size === ids.length, "Sponsor logos must be unique.").default([]),
  backgroundAssetId: identifier.nullish().transform(value => value ?? null),
  titleAssetId: identifier.nullish().transform(value => value ?? null),
  coverAssetId: identifier.nullish().transform(value => value ?? null),
  collaboratorIds: z.array(identifier).max(MAX_CHALLENGE_COLLABORATORS)
    .refine(ids => new Set(ids).size === ids.length, "Collaborators must be unique.").default([]),

  topics: z.array(z.enum(CHALLENGE_TOPIC_OPTIONS)).max(MAX_CHALLENGE_TOPICS)
    .refine(values => new Set(values).size === values.length).default([]),
  coverImage: z.enum(Object.keys(CHALLENGE_COVER_IMAGES)).default(DEFAULT_CHALLENGE_COVER),
  deadline: z.iso.datetime({ offset: true }),
  questions: z.array(question).max(20).refine(q => new Set(q.map(v => v.id)).size === q.length)
    .refine(q => q.filter(v => v.type === "FILE_UPLOAD").length <= 12),
});
export const collaboratorSearchInput = z.strictObject({
  q: z.string().trim().min(2).max(80),
});
export const collaboratorResponseInput = z.strictObject({
  decision: z.enum(["ACCEPTED", "DECLINED"]),
});
export const challengeAssetUploadInput = z.strictObject({ kind: z.enum(Object.keys(CHALLENGE_MEDIA_KINDS)) });
export const saveInput = z.strictObject({ saved: z.boolean() });
export const createInput = opportunityInput.extend({ requestKey: identifier });
export const editInput = opportunityInput.extend({ expectedVersion: version });
export const statusInput = z.strictObject({ expectedVersion: version, status: z.enum(["PUBLISHED", "PAUSED", "CLOSED", "CANCELLED", "REMOVED"]) });
export const editorInput = z.strictObject({
  expectedVersion: version,
  draft: z.object({type: z.literal("JOB"), title: z.string(), description: z.string(), location: z.string(),
      details: z.record(z.string(),z.unknown()), questions: z.array(z.unknown()).max(20) }).passthrough()
    .refine(d => d.type === "JOB" && JSON.stringify(d).length <= 65536).nullable(),
});
const field = text(100).min(1).optional();
const pay = z.coerce.number().min(0).max(1e9).optional();
const jobFilters = {
  category: field, specialization: field, organization: field, country: field, region: field, city: field,
  experience: field, education: field, employment: z.enum(Object.keys(JOB_TYPES)).optional(),
  mode: z.enum(["REMOTE","HYBRID","IN_PERSON"]).optional(),
  minPay: pay, maxPay: pay, currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  period: z.enum(Object.keys(JOB_SALARY_PERIODS)).optional(), postedDays: z.coerce.number().int().positive().max(365).optional(),
  deadlineBy: z.iso.date().refine(d => d >= "0001-01-01").optional(), sort: z.enum(["deadline","newest","relevance"]).optional(),
};
function validPay(f) {
  return (f.minPay == null && f.maxPay == null) || Boolean(f.currency && f.period && !(f.minPay > f.maxPay));
}
const payMessage = "Choose currency and pay period and check the range.";
export const searchInput = z.strictObject({name: text(80).min(1), alerts: z.boolean(),
  filters: z.strictObject({q: text(80).optional(), ...jobFilters}).refine(validPay,payMessage)});
export const alertInput = z.strictObject({expectedVersion: version, alerts: z.boolean().nullable()});
export const browseInput = z.strictObject({
  ...jobFilters,
  q: text(80).default(""), type: z.enum(Object.keys(OPPORTUNITY_TYPES)).optional(), cursor: identifier.optional(),
  hostId: identifier.optional(),
  saved: z.enum(["true"]).optional(),
  following: z.enum(["true"]).optional(),
}).refine(validPay,payMessage).refine(q => q.type === "JOB" || !Object.keys(jobFilters).some(k => k in q), "Select Jobs to use job filters.");
export const listInput = z.strictObject({ cursor: identifier.optional() });
export const reviewListInput = z.strictObject({ name: text(80).optional(), jobStage: z.enum(Object.keys(jobLabels)).optional(), cursor: identifier.optional(), opportunityId: identifier.optional(),
  status: z.enum(["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "SELECTED", "NOT_SELECTED", "WITHDRAWN", "CLOSED"]).optional() });
export const applicationInput = z.strictObject({
  expectedVersion: version, expectedOpportunityVersion: version,
  action: z.enum(["SAVE", "SUBMIT"]),
  shareProfile: z.boolean().default(false),
  // Separate opt-in for displaying participation on public Challenge cards.
  competitionConsent: version.optional(), publicParticipant: z.boolean().default(false),
  jobContact: z.unknown().optional(), contactConsent: z.boolean().optional(),
  jobDeclarations: z.record(z.string().max(64), z.enum(["MEETS","DOES_NOT_MEET","UNSURE"])).refine(v => Object.keys(v).length <= 600).optional(),
  scholarshipDeclarations: z.record(z.string().max(64), z.enum(["MEETS", "DOES_NOT_MEET", "UNSURE"])).refine(v => Object.keys(v).length <= 80).optional(),
  answers: z.record(identifier, z.union([text(5000), z.boolean(), z.array(text(150).min(1)).max(12)])).refine(v => Object.keys(v).length <= 20 + MAX_CHALLENGE_POST_TYPES),
});
export const scholarshipAssignmentInput = z.strictObject({ expectedVersion: version,
  membershipIds: z.array(identifier).min(1).max(10).refine(ids => new Set(ids).size === ids.length) });
export const scholarshipAssessmentInput = z.strictObject({ expectedVersion: version,
  checks: z.record(z.string().max(64), z.enum(["CONFIRMED", "NOT_MET", "UNVERIFIED"])).refine(v => Object.keys(v).length <= 80),
  scores: z.record(identifier, z.number().int().min(0).max(100)).refine(v => Object.keys(v).length <= 10),
  overallScore: z.number().int().min(0).max(100).optional(),
  recommendation: z.enum(["RECOMMEND", "DO_NOT_RECOMMEND"]),
  notes: text(2000).min(1) });
export const scholarshipRankingInput = z.strictObject({ stage: z.enum(["WAITLISTED", "OFFERED", "ACCEPTED", "CONFIRMED", "DECLINED"]).optional(), offset: z.coerce.number().int().min(0).max(1000000).default(0) });
export const versionInput = z.strictObject({ expectedVersion: version });
export const withdrawInput = versionInput;
export const decisionInput = z.strictObject({ expectedVersion: version,
  status: z.enum(["UNDER_REVIEW", "SHORTLISTED", "SELECTED", "NOT_SELECTED"]), feedback: text(1000).default("") });
export const uploadInput = z.strictObject({ expectedVersion: z.coerce.number().pipe(version), questionId: identifier });

export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw fail(400, result.error.issues[0]?.message || "Check the opportunity form.");
  return result.data;
}

export function validateAnswers(questions, answers, attachments, complete, postRequirements = []) {
  if (Object.keys(answers).some(id => !questions.some(q => q.id === id && q.type !== "FILE_UPLOAD") &&
    !postRequirements.some(r => r.id === id)))
    throw fail(400, "The application questions changed. Reload before continuing.");
  for (const req of postRequirements) {
    const answer = answers[req.id];
    if ((answer === undefined || answer === "") && complete)
      throw fail(400, `Add a ${CHALLENGE_POST_TYPES[req.type]} for your Challenge submission.`);
    if (answer === undefined || answer === "") continue;
    if (typeof answer !== "string") throw fail(400, "Enter a BrightWay post link or caption.");
    if (req.type === "CAPTION") {
      const count = countChallengeWords(answer);
      if (count > req.maxWords || count < req.minWords)
        throw fail(400, `Caption must have ${req.minWords}–${req.maxWords} words.`);
    } else if (!identifier.safeParse(answer).success) {
      throw fail(400, "Use a valid BrightWay post ID for your submission.");
    }
  }
  for (const q of questions) {
    const value = answers[q.id];
    const empty = value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
    if (q.type === "FILE_UPLOAD") {
      if (complete && q.required && !attachments.some(a => a.questionId === q.id)) throw fail(400, `Upload a file for: ${q.label}`);
      continue;
    }
    if (empty) { if (complete && q.required) throw fail(400, `Complete: ${q.label}`); continue; }
    const valid = q.type === "YES_NO" ? typeof value === "boolean"
      : q.type === "MULTIPLE_CHOICE" ? Array.isArray(value) && new Set(value).size === value.length && value.every(v => q.options.includes(v))
      : q.type === "SINGLE_CHOICE" ? typeof value === "string" && q.options.includes(value)
      : typeof value === "string" && value.length <= (q.type === "SHORT_ANSWER" ? 500 : 5000);
    if (!valid) throw fail(400, `Check your answer to: ${q.label}`);
    if (q.type === "LONG_ANSWER" && q.wordLimit && typeof value === "string" &&
        value.trim().split(/\s+/).filter(Boolean).length > q.wordLimit)
      throw fail(400, `Answer for ${q.label} exceeds ${q.wordLimit} words.`);
  }
}

export const opportunityTransitions = {
  DRAFT: ["PUBLISHED", "CANCELLED", "REMOVED"], PUBLISHED: ["PAUSED", "CLOSED", "CANCELLED", "REMOVED"],
  PAUSED: ["PUBLISHED", "CLOSED", "CANCELLED", "REMOVED"], CLOSED: ["REMOVED"], CANCELLED: ["REMOVED"], REMOVED: [],
};
export const applicationTransitions = {
  SUBMITTED: ["UNDER_REVIEW", "SHORTLISTED", "SELECTED", "NOT_SELECTED"],
  UNDER_REVIEW: ["SHORTLISTED", "SELECTED", "NOT_SELECTED"], SHORTLISTED: ["UNDER_REVIEW", "SELECTED", "NOT_SELECTED"],
  SELECTED: [], NOT_SELECTED: [], WITHDRAWN: [], DRAFT: [],
};

const awardCommand = action => ({ action: z.literal(action), expectedVersion: version });
export const awardInput = z.discriminatedUnion("action", [
  z.strictObject({ ...awardCommand("INVITE"), startsAt: z.iso.datetime(), location: z.string().trim().min(1).max(500) }),
  z.strictObject(awardCommand("CANCEL_INTERVIEW")),
  z.strictObject({ ...awardCommand("SCORE"), score: z.number().int().min(0).max(100), notes: z.string().trim().min(1).max(2000) }),
  z.strictObject(awardCommand("WAITLIST")),
  z.strictObject(awardCommand("CONFIRM")),
  z.strictObject(awardCommand("ISSUE")),
]);
export const offerResponseInput = z.strictObject({ expectedVersion: version, response: z.enum(["ACCEPTED", "DECLINED"]) });

export const teamChange = z.strictObject({
  expectedVersion: version,
  assignments: z.array(z.strictObject({ membershipId: identifier,
    role: z.enum(Object.keys(jobRoles)) })).max(50),
  capacity: z.number().int().min(1).max(1000000).optional(),
});
export const jobAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("NOTE"), expectedVersion: version, body: text(2000) }),
  z.strictObject({ action: z.literal("MOVE"), expectedVersion: version, stage: text(32), message: text(1000) }),
]);

export const competitionAcceptance=z.strictObject({expectedVersion:version,revision:version});
