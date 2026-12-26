import { expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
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
