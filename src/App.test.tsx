import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { App } from "./App";

test("renders a badge inside the primitives card", () => {
  render(<App />);
  const card = screen.getByLabelText("Primitives smoke test");
  expect(
    within(card).getByRole("heading", { name: "Primitives" }),
  ).toBeVisible();
  expect(within(card).getByText("Ready")).toBeVisible();
});
