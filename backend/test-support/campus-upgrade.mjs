import { managementStaffFixture } from "./management-database-fixture.js";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { tokenHash } from "../src/modules/auth/session.service.js";
import { createCampusService } from "../src/modules/campus/campus.service.js";
import { seedOrganizationProfile } from "./organization-profile-seed.js";

async function upgrade() {
  const connectionString = process.env.TEST_DATABASE_URL;
  const target = new URL(connectionString);
  if (process.env.GITHUB_ACTIONS !== "true" || target.hostname !== "127.0.0.1" || target.pathname !== "/brightway_campus_upgrade_test") throw Error("Isolated Actions database required");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const now = () => new Date();
  const accounts = [], people = [], requests = [], organizations = [];
  const productWhere = { product_countryCode: { product: "VIRTUAL_CAMPUS", countryCode: "LR" } };

  async function account(label) {
    const marker = randomUUID().slice(0, 8);
    const a = await db.account.create({ data: { username: "camp_" + label + "_" + marker,
      email: label + "_" + marker + "@example.invalid", emailVerifiedAt: now(), passwordHash: "synthetic",
      person: { create: { firstName: "Test", lastName: label } } } });
    accounts.push(a.id); people.push(a.personId);
    await db.mfaFactor.create({ data: { accountId: a.id, enabled: true, encryptedSecret: "test-only",
      windowStart: now(), version: 1 } });
    const token = randomBytes(32).toString("hex");
    const session = await db.session.create({ data: { accountId: a.id, tokenHash: tokenHash(token),
      expiresAt: new Date(Date.now() + 3600000), mfaVersion: 1, mfaVerifiedAt: now() } });
    return { username: a.username, token, id: a.id, sessionId: session.id, actor: { accountId: a.id, sessionId: session.id } };
  }
  async function org(owner, country, secondary = false, type = "SCHOOL") {
    const name = "Synthetic Campus " + randomUUID().slice(0, 8);
    const assignedAgentId = accounts.find(id => id !== owner.id);
    const decidedById = accounts.find(id => id !== owner.id && id !== assignedAgentId);
    const req = await db.organizationRequest.create({ data: { applicantId: owner.id,
      assignedAgentId, decidedById, decidedAt: now(), version: 4, idempotencyKey: randomUUID(),
      inputHash: "a".repeat(64), fingerprint: randomUUID(), name, type, offersTraining: true,
      representativeRole: "Administrator", countryCode: country, region: "Testing", city: "Test City",
      address: "Synthetic test address", status: "APPROVED", targetAt: now() } });
    requests.push(req.id);
    const row = await db.organization.create({ data: { requestId: req.id, name, type,
      offersTraining: true, verifiedAt: now(), memberships: { create: { accountId: owner.id, role: "PRIMARY_ADMIN" } },
      locations: { create: [{ countryCode: country, region: "Testing", city: "Test City", address: "Synthetic site", verifiedAt: now() },
        ...(secondary ? [{ countryCode: "LR", region: "Montserrado", city: "Monrovia", address: "Verified Liberia operation",
          verifiedAt: now(), primary: false }] : [])] } } });
    organizations.push(row.id);
    return seedOrganizationProfile(db, row.id, now());
  }
  const campus = createCampusService({prisma:db,now});
  try {
    if (process.argv[2] === "verify") {
      const [student] = await db.degreeStudent.findMany({include:{curriculum:{include:{program:true}}}});
      assert.equal(student.number,"LEGACY-000001");
      assert.equal(student.admissionId,null);
      assert.equal(student.curriculum.program.sourceId,null);
      const {id:sessionId} = await db.session.findFirstOrThrow({where:{accountId:student.accountId}});
      const view = await campus.degreeDashboard({accountId:student.accountId,sessionId},student.campusId);
      assert.equal(view.me.number,student.number);
      assert.equal(view.me.curriculum.program.code,"SCI");
      assert.equal(view.me.curriculum.level,"First");
      assert.equal(view.registrar,false);
      const reviewer = await db.managementStaff.findUniqueOrThrow({ where: { username: "upgrade_reviewer" } });
      assert.deepEqual(reviewer.capabilities, ["identity-reviewer"]);
      assert.equal(reviewer.isSuperAdmin, false);
      assert.equal(reviewer.version, 1);
      const action = await db.managementAction.findFirstOrThrow({ where: { actorId: reviewer.id } });
      assert.equal(action.targetId, student.accountId);
      assert.equal(action.reason, "Historical review");
      await assert.rejects(db.managementAction.update({
        where: { id: action.id }, data: { reason: "Unauthorized rewrite" },
      }), /Audit history is immutable/);
      assert.deepEqual(await db.managementAction.findUniqueOrThrow({ where: { id: action.id } }), action);
      console.log("Verified preserved management role and immutable historical action");
      console.log("Verified preserved student and scoped dashboard after populated upgrade");
      return;
    }
    assert.equal(process.argv[2],"seed");
    const [before] = await db.$queryRaw`SELECT count(*)::int AS count FROM information_schema.columns WHERE table_name='DegreeStudent' AND column_name='admissionId'`;
    assert.equal(before.count,0);

    await db.productAvailability.upsert({ where: productWhere, create: { product: "VIRTUAL_CAMPUS", countryCode: "LR", enabled: true }, update: { enabled: true } });
    const owner = await account("owner"), learner = await account("learner");
    await account("reviewer");
    const reviewer = await managementStaffFixture(db, {
      username: "upgrade_reviewer", email: "upgrade_reviewer@example.invalid",
    });
    await db.managementAction.create({ data: {
      actorId: reviewer.id, requestKey: randomUUID(), requestHash: "a".repeat(64),
      action: "REVIEW", targetType: "ACCOUNT", targetId: learner.id,
      reason: "Historical review", result: { reviewed: true },
    } });
    const { id } = await org(owner, "LR");
    const start = await campus.setup(owner.actor,id,{enabledEngines:["HIGHER_EDUCATION"],displayName:"Upgrade campus",expectedVersion:0,contactEmail:null});
    await campus.activate(owner.actor,id,{expectedVersion:start.version});
    // Explicit projections only reference columns present at the previous schema boundary.
    const select = {id:true};
    const program = await db.degreeProgram.create({select,data:{campusId:id,code:"SCI",name:"Science",qualification:"Bachelor",description:"Program",
      credits:120,duration:"4 years",requirements:"High school",graduation:"Pass",archived:false}});
    const curriculum = await db.degreeCurriculum.create({select,data:{campusId:id,programId:program.id,revision:1,level:"First"}});
    await db.degreeStudent.create({select,data:{campusId:id,curriculumId:curriculum.id,accountId:learner.id,status:"ACTIVE",number:"LEGACY-000001"}});
  } finally {
    await db.$disconnect();
  }
}
await upgrade();
