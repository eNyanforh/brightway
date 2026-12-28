import assert from "node:assert/strict";

export async function checkRegistrar({ db, campus, owner, org, scope, account, service, input, expectedId }) {
  const { actor, id } = await account("registrar");
  const manage = "organization.campus.academics.manage";
  const permission = "organization.campus.register";
  const member = await db.organizationMembership.create({ data: {
    organizationId: org.id, accountId: id, role: "STAFF", permissions: [manage],
  } });
  const register = values => scope === "TVET"
    ? service.enrol(actor, org.id, values)
    : service.register(actor, org.id, values);
  const workspace = () => campus.workspace(actor, org.id, "enrollment");
  assert.equal((await service.setup(actor, org.id)).canManage, true);
  await assert.rejects(register(input), { status: 403 });
  await assert.rejects(workspace(), { status: 403 });
  await db.organizationMembership.update({ where: { id: member.id }, data: { permissions: [] } });
  const change = (enabled, expectedGrantVersion) => campus.setPermission(owner.actor, org.id, member.id, {
    scope, permission, enabled, expectedGrantVersion, expectedVersion: 2 + expectedGrantVersion,
  });
  await change(true, 0);
  assert.deepEqual((await workspace()).enginePermissions[scope], [permission]);
  const setup = await service.setup(actor, org.id);
  assert.equal(setup.canRegister, true);
  assert.equal(setup.canManage, false);
  assert.equal((await register(input)).id, expectedId);
  await assert.rejects(service.staffReport(actor, org.id, expectedId), { status: 403 });
  await assert.rejects(campus.assertBilling(actor, org.id), { status: 403 });
  if (scope === "TVET") {
    await assert.rejects(service.complete(actor, org.id, expectedId, { expectedVersion: 1 }), { status: 403 });
  } else {
    await assert.rejects(register({ ...input, source: "RETURNING", progression: "PROMOTE" }), { status: 403 });
  }
  await change(false, 1);
  await assert.rejects(workspace(), { status: 403 });
  await assert.rejects(register(input), { status: 403 });
  const audit = await db.virtualCampusAudit.findMany({ where: { campusId: org.id, action: "PERMISSION_CHANGED" } });
  assert.deepEqual(audit.filter(row => row.data.membershipId === member.id && row.data.permission === permission &&
    row.data.scope === scope && row.actorId === owner.id).map(row => row.data.enabled).sort(), [false, true]);
}
