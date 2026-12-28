import test from "node:test";
import assert from "node:assert/strict";
import { campusMemberPermissions } from "../src/modules/campus/campus-permissions.js";

const register = "organization.campus.register";
const manage = "organization.campus.academics.manage";

test("D14 delegated Degree registration requires an active membership and a current engine grant", async () => {
  const campus = { organizationId: "campus-a", engine: "GRADE_SCHOOL",
    enabledEngines: ["GRADE_SCHOOL", "TVET", "HIGHER_EDUCATION"] };
  const member = { id: "member-a", enabled: true, role: "STAFF", permissions: [manage, register] };
  const grants = [];
  const db = { campusPermissionGrant: { async findMany({ where }) {
    assert.equal(where.campusId, campus.organizationId);
    assert.equal(where.membershipId, member.id);
    assert.ok(campus.enabledEngines.includes(where.scope));
    return grants.filter(row => row.scope === where.scope);
  } } };
  const permissions = scope => campusMemberPermissions(db, campus, member, scope);
  const degree = "HIGHER_EDUCATION";
  grants.push({ scope: degree, permission: manage, enabled: true });
  assert.deepEqual(await permissions(degree), [manage]);
  const delegation = { scope: degree, permission: register, enabled: true };
  grants.push(delegation);
  assert.deepEqual(await permissions(degree), [manage, register]);
  assert.deepEqual(await permissions("GRADE_SCHOOL"), [manage]);
  assert.deepEqual(await permissions("TVET"), []);
  member.enabled = false;
  assert.deepEqual(await permissions(degree), []);
  member.enabled = true;
  delegation.enabled = false;
  assert.deepEqual(await permissions(degree), [manage]);
  delegation.enabled = true;
  campus.enabledEngines = ["GRADE_SCHOOL", "TVET"];
  assert.deepEqual(await permissions(degree), []);
});
