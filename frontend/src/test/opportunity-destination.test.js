import { expect, it } from "vitest";
import { authDestination } from "../auth/auth-destination";

const org = "2b879905-25c9-44a9-a0ec-1474c957bcc1";
const id = "98261ad1-0daa-4444-befd-128a8d4da04b";
const queue = `/organization-workspace/${org}/applications`;

it.each(["challenge","review", "vacancy", "hiringJob", "hiring"])("restores only the original %s target", key => {
  const search = `?${key}=${id}`;
  expect(authDestination(queue, search)).toBe(queue + search);
  expect(authDestination(queue, search + search.replace("?", "&"))).toBe(queue);
  expect(authDestination(queue, search + "#extra")).toBe(queue);
});

it("discards unrelated parameters and refuses unrecognized return paths", () => {
  expect(authDestination(queue)).toBe(queue);
  for (const search of ["?review=invalid", "?next=https://example.invalid", "?hiring=" + id + "&review=" + id, {}])
    expect(authDestination(queue, search)).toBe(queue);
  for (const path of ["/" + queue, queue + "/..", queue.replace(org, "invalid"), "https://example.invalid" + queue])
    expect(authDestination(path, "?review=" + id)).toBe("/explore");
  expect(authDestination("/applications/" + id, "?review=" + id)).toBe("/applications/" + id);
});

it("keeps only supported landing page filters when signing in", () => {
  for (const type of ["SCHOLARSHIP", "JOB", "CHALLENGE"]) {
    expect(authDestination("/opportunities", "?type=" + type)).toBe("/opportunities?type=" + type);
  }
  for (const search of ["?type=JOB&next=/admin", "?type=OTHER", "?type=JOB#extra", {}]) {
    expect(authDestination("/opportunities", search)).toBe("/opportunities");
  }
});

it("restores only the organization request form without arbitrary parameters", () => {
  expect(authDestination("/organizations/new", "?next=/admin")).toBe("/organizations/new");
  expect(authDestination("/organizations/new/other")).toBe("/explore");
  expect(authDestination("//organizations/new")).toBe("/explore");
});
