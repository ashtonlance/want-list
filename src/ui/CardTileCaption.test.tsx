import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { CardTileIdentity, CardTilePrice } from "./CardTileCaption";

it("puts the collector number and language before a long set name", () => {
  const { container, getByText } = render(
    <CardTileIdentity
      set="Scarlet & Violet Promotional Cards"
      number="087/080"
      language="JP"
      printing="Special Art Rare"
    />,
  );
  expect(container.textContent).toBe("#087/080 · JPScarlet & Violet Promotional CardsSpecial Art Rare");
  expect(getByText("Scarlet & Violet Promotional Cards").title).toBe("Scarlet & Violet Promotional Cards");
});

it("distinguishes a shipped offer from unknown pricing without inventing a value", () => {
  const view = render(<CardTilePrice amount="$17.50" label="Shipped" deal />);
  expect(view.getByText("Shipped")).toBeTruthy();
  expect(view.getByText("$17.50").classList.contains("deal")).toBe(true);
  view.rerender(<CardTilePrice amount={null} label="No price yet" />);
  expect(view.container.textContent).toBe("No price yet");
});
