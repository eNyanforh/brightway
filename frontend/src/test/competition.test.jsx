import { groups } from "../../../shared/competition.mjs";
import { expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { Participation } from "../components/opportunities/Participation";
import { opportunitiesApi } from "../api/opportunities";
import {
  CompetitionFields,
  Terms,
} from "../components/opportunities/Competition";

function Studio() {
  const [details, set] = useState({ competition: { zone: "UTC", rounds: [] } });
  return (
    <>
      <CompetitionFields draft={{ details }} field={(_, value) => set(value)} />
      <Terms row={{ details }} />
    </>
  );
}
it("retains competition terms and clears team sizes when switching to individual", () => {
  render(<Studio />);
  fireEvent.change(screen.getByLabelText(/^Participation/), {
    target: { value: "Both" },
  });
  fireEvent.change(screen.getByLabelText("Minimum team size"), {
    target: { value: "2" },
  });
  fireEvent.change(screen.getByLabelText("Competition rules"), {
    target: { value: "Original entries only" },
  });
  expect(
    screen.getByText("Original entries only", { selector: "dd" }),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/^Participation/), {
    target: { value: "Individual" },
  });
  expect(screen.queryByLabelText("Minimum team size")).toBeNull();
});

it("shows every configured organizer text field in the participant guide", () => {
  const { container } = render(<Studio />);
  for (const fields of Object.values(groups)) {
    for (const [key, label] of Object.entries(fields)) {
      const text =
        key === "website" ? "https://example.org/contest" : "Verified " + key;
      fireEvent.change(screen.getByLabelText(label, { selector: "textarea" }), {
        target: { value: text },
      });
      expect(container.querySelector("dl").textContent).toContain(text);
    }
  }
  expect(container.querySelector("dl a").getAttribute("href")).toBe(
    "https://example.org/contest",
  );
});

it("shows only aggregate report filters to a coordinator", async () => {
  const row = { id: "challenge-fixture", version: 3, details: { competition: {} }, questions: [] };
  const fetchEntries = vi.spyOn(opportunitiesApi, "entries").mockResolvedValue({
    role: "COORDINATOR", revision: 3, totals: { entries: 1 }, items: [], more: false,
  });
  render(<Participation row={row} host="organization-fixture" />);
  fireEvent.click(screen.getByRole("button", { name: "Participant management" }));
  await screen.findByText(/Coordinator access includes aggregate reports/);
  expect(screen.getByText("Registration report")).toBeTruthy();
  expect(screen.getByLabelText("Created from")).toBeTruthy();
  expect(screen.queryByLabelText("Team or username")).toBeNull();
  expect(screen.queryByLabelText("Registration status")).toBeNull();
  expect(screen.queryByText("No matching entries.")).toBeNull();
  expect(fetchEntries).toHaveBeenCalledWith(row.id, "organization-fixture", { page: 1 }, expect.any(AbortSignal));
});
