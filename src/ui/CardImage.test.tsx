import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { tcgImage } from "~/lib/images";
import { CardImage, HeroImage } from "./CardImage";

afterEach(cleanup);

it("recovers the same printing, stops after all known formats fail and retries on reconnect", () => {
  const view = render(<CardImage name="Pikachu" src={tcgImage(42)} alt="card" />);
  const image = () => view.getByAltText("card");
  fireEvent.error(image());
  expect(image().getAttribute("src")).toBe(tcgImage(42, true));
  fireEvent.error(image());
  expect(image().getAttribute("src")).toContain("/42_200w.jpg");
  fireEvent.error(image());
  expect(image().getAttribute("src")).toContain("/42.jpg");
  fireEvent.error(image());
  expect(image().getAttribute("src")).toBe(tcgImage(42) + "?image-retry=1");
  fireEvent.error(image());
  expect(view.queryByAltText("card")).toBeNull();
  expect(view.getByText("Pikachu")).toBeTruthy();
  fireEvent(window, new Event("online"));
  expect(image().getAttribute("src")).toBe(tcgImage(42));
});

it("uses the high-resolution TCGdex image when the detail thumbnail fails", () => {
  const url = "https://assets.tcgdex.net/en/sv/sv01/001/";
  const view = render(<HeroImage src={url + "low.webp"} name="Sprigatito" />);
  const image = view.getByAltText("Sprigatito card");
  fireEvent.error(image);
  expect(view.getByAltText("Sprigatito card").getAttribute("src")).toBe(url + "high.webp");
  fireEvent.load(view.getByAltText("Sprigatito card"));
  expect(view.getByAltText("Sprigatito card").classList.contains("ready")).toBe(true);
});

it("does not guess an alternate for a custom photo or carry an error to another card", () => {
  const view = render(<CardImage src="https://example.org/photo.jpg" name="A" alt="photo" />);
  fireEvent.error(view.getByAltText("photo"));
  expect(view.getByText("A")).toBeTruthy();
  view.rerender(<CardImage src={tcgImage(11)} name="B" alt="photo" />);
  expect(view.getByAltText("photo").getAttribute("src")).toBe(tcgImage(11));
});

it("labels base artwork when a White Flare Master Ball photo has no working size", () => {
  const view = render(<CardImage name="Vullaby (Master Ball Pattern)" src={tcgImage(642681)} alt="card" />);
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(642512));
  expect(view.getByText("Base art").getAttribute("title")).toBe("Exact version not shown");
});

it.each([
  [676876, 675841],
  [676905, 675878],
  [676907, 675881],
  [676908, 675883],
  [676909, 675884],
  [676912, 675889],
  [676921, 675900],
  [637100, 636364],
  [676949, 675935],
  [676965, 675956],
  [677001, 675824],
  [677069, 675909],
  [485083, 263857],
  [637454, 263859],
  [637532, 272388],
  [179435, 179429],
  [198364, 198360],
  [96484, 96390],
  [199321, 199330],
  [607999, 475428],
  [152839, 126938],
  [98170, 84881],
  [272298, 274359],
  [680245, 285254],
  [607368, 285257],
  [637299, 636622],
  [630284, 588800],
  [630157, 567350],
  [692383, 566918],
  [477605, 84424],
  [479771, 84425],
  [479965, 90013],
  [480013, 83991],
  [480704, 86436],
  [480930, 87658],
])("labels verified base art for public product %i after all exact URLs fail", (product, base) => {
  const view = render(<CardImage name="Parallel card" src={tcgImage(product)} alt="card" />);
  expect(view.queryByText("Base art")).toBeNull();
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(base));
  expect(view.getByText("Base art").getAttribute("title")).toBe("Exact version not shown");
});

it("tries exact alternate-provider art before showing a labeled base printing", () => {
  const alternate = "https://assets.tcgdex.net/en/sv/test/001/low.webp";
  const view = render(
    <CardImage name="Vullaby" src={tcgImage(642681)} alternateSrc={alternate} alt="card" />,
  );
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  expect(view.getByAltText("card").getAttribute("src")).toBe(alternate);
  expect(view.queryByText("Base art")).toBeNull();
});

it("uses four exact Morpeko pieces in artwork order only after the combined scan fails", () => {
  const view = render(<CardImage name="Morpeko V-UNION" src={tcgImage(495215)} alt="card" />);
  expect(view.queryByRole("img", { name: "Morpeko V-UNION, four individual cards" })).toBeNull();
  for (let i = 0; i < 5; i++) fireEvent.error(view.getByAltText("card"));
  const bundle = view.getByRole("img", { name: "Morpeko V-UNION, four individual cards" });
  const pieces = [...bundle.querySelectorAll("img")];
  expect(pieces.map((node) => node.getAttribute("src"))).toEqual(
    [477065, 477066, 477067, 477068].map((id) => tcgImage(id)),
  );
  const first = pieces[0];
  if (!first) throw new Error("Expected the first bundle piece");
  fireEvent.error(first);
  expect(bundle.querySelector("img")?.getAttribute("src")).toBe(tcgImage(477065, true));
  expect(view.queryByText("Base art")).toBeNull();
  view.rerender(<CardImage name="Morpeko piece" src={tcgImage(477065)} alt="card" />);
  expect(view.getByAltText("card").getAttribute("src")).toBe(tcgImage(477065));
  expect(view.queryByRole("img", { name: "Morpeko V-UNION, four individual cards" })).toBeNull();
});
