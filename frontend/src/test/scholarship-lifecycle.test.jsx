import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import ScholarshipLifecycle from "../components/opportunities/ScholarshipLifecycle";
import ScholarshipReferencesPage from "../pages/ScholarshipReferencesPage";
import { AuthContext } from "../auth/auth-context";

const base = { id: "app1", version: 7, scholarshipLifecycle: { interviews: [], references: [], events: [], award: null } };
const renderLifecycle = (app, mode, submit) => render(<MemoryRouter><ScholarshipLifecycle app={app} mode={mode} disabled={false} submit={submit} /></MemoryRouter>);
it("applicants respond to interviews and consent to independent reference requests without seeing statements", async () => {
  const submit = vi.fn(), user = userEvent.setup();
  const app = { ...base, scholarshipLifecycle: { ...base.scholarshipLifecycle, canRespondInterview: true, canRequestReference: true,
    interviewRequired: true, interviews: [{ id: "interview1", status: "SCHEDULED", startsAt: "2099-01-01T12:00:00Z", durationMinutes: 45, mode: "ONLINE", instructions: "Join at the institution's meeting" }],
    references: [{ id: "ref1", status: "SUBMITTED", referee: { username: "tutor" }, statement: "Private reference statement" }] } };
  renderLifecycle(app, "owner", submit);
  expect(screen.queryByText("Private reference statement")).toBeNull();
  await user.selectOptions(screen.getByLabelText("Interview response"), "RESCHEDULE_REQUESTED");
  expect(screen.getByRole("button", { name: "Save interview response" }).disabled).toBe(true);
  await user.type(screen.getByLabelText("Message to organization"), "Alternative time please");
  await user.click(screen.getByRole("button", { name: "Save interview response" }));
  expect(submit).toHaveBeenCalledWith({ expectedVersion: 7, action: "RESPOND_INTERVIEW", interviewId: "interview1", response: "RESCHEDULE_REQUESTED", message: "Alternative time please" });
  await user.type(screen.getByLabelText("Referee’s BrightWay username"), "@newtutor");
  expect(screen.getByRole("button", { name: "Request private reference" }).disabled).toBe(true);
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Request private reference" }));
  expect(submit).toHaveBeenCalledWith({ expectedVersion: 7, action: "REQUEST_REFERENCE", username: "newtutor", consent: true });
});
it("applicant award acceptance is explicit and overdue offers cannot be accepted", async () => {
  const submit = vi.fn(), user = userEvent.setup();
  const award = { id: "award", status: "OFFERED", amount: "100.00", currency: "USD", responseDeadline: "2099-01-01T12:00:00Z", disbursements: [], remainingAmount: "100.00", recordedAmount: "0.00" };
  const app = { ...base, scholarshipLifecycle: { ...base.scholarshipLifecycle, award, canRespondAward: true } };
  const { rerender } = renderLifecycle(app, "owner", submit);
  await user.selectOptions(screen.getByLabelText("Award response"), "ACCEPTED");
  await user.click(screen.getByRole("button", { name: "Confirm award response" }));
  expect(submit).toHaveBeenCalledWith({ action: "RESPOND_AWARD", expectedVersion: 7, response: "ACCEPTED", message: "" });
  rerender(<MemoryRouter><ScholarshipLifecycle app={{ ...app, version: 8, scholarshipLifecycle: { ...app.scholarshipLifecycle, award: { ...award, overdue: true } } }} mode="owner" disabled={false} submit={submit} /></MemoryRouter>);
  expect(screen.queryByRole("option", { name: "Accept award" })).toBeNull();
});
it("administrators record external fulfillment while the interface clearly distinguishes records from fund transfers", async () => {
  const submit = vi.fn(), user = userEvent.setup();
  const app = { ...base, scholarshipLifecycle: { ...base.scholarshipLifecycle, canManageAward: true, award: { status: "ACCEPTED", amount: "100.00", currency: "USD", remainingAmount: "100.00", recordedAmount: "0.00", disbursements: [], activeRecords: 0, complete: false } } };
  renderLifecycle(app, "admin", submit);
  expect(screen.getByText(/not transfers processed by BrightWay/)).toBeTruthy();
  await user.type(screen.getByLabelText("Amount (USD)"), "25.50");
  await user.type(screen.getByLabelText("External reference (no banking or account details)"), "receipt-123");
  await user.type(screen.getByLabelText("Applicant-visible description"), "Tuition externally paid.");
  fireEvent.change(screen.getByLabelText("Fulfilled at"), { target: { value: "2030-01-15T12:00" } });
  await user.click(screen.getByRole("button", { name: "Record fulfillment" }));
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ action: "RECORD_FULFILLMENT", expectedVersion: 7, kind: "CASH", amount: "25.50", reference: "receipt-123", description: "Tuition externally paid." }));
});
it("independent referees can submit a confidential response only after explicit consent", async () => {
  const writes = [], row = { id: "ref-1", version: 1, status: "PENDING", applicantName: "Applicant", scholarshipTitle: "Merit Scholarship", organizationName: "University", expiresAt: "2099-01-01T00:00:00Z", canRespond: true };
  const reply = data => Promise.resolve(new Response(JSON.stringify({ success: true, data }), { headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", vi.fn((url, init) => {
    if (init.method === "POST") { const body = JSON.parse(init.body); writes.push(body); return reply({ ...row, version: 2, status: "SUBMITTED", canRespond: false, relationship: body.relationship, statement: body.statement }); }
    return reply({ items: [row], nextCursor: null });
  }));
  render(<AuthContext.Provider value={{ account: { id: "referee" } }}><MemoryRouter><ScholarshipReferencesPage /></MemoryRouter></AuthContext.Provider>);
  const user = userEvent.setup();
  await screen.findByRole("heading", { name: "Applicant" });
  await user.type(screen.getByLabelText("How do you know the applicant?"), "Academic tutor");
  await user.type(screen.getByLabelText("Confidential reference statement"), "I taught the applicant and recommend them.");
  expect(screen.getByRole("button", { name: "Submit confidential reference" }).disabled).toBe(true);
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Submit confidential reference" }));
  await waitFor(() => expect(writes).toEqual([{ expectedVersion: 1, response: "SUBMITTED", consent: true, relationship: "Academic tutor", statement: "I taught the applicant and recommend them." }]));
  await screen.findByText("submitted");
});
