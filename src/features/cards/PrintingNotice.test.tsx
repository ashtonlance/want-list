import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { cleanup, fireEvent, render as mount, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { parseCatalog } from "~/features/catalog/catalog";
import { gems } from "~/features/explore/gems/catalog";
import { gemKey } from "~/features/explore/gems/prices";
import { catalogLiveCard } from "~/features/explore/live";
import { CatalogTiles } from "~/features/list/CatalogTiles";
import { testCard } from "./testCard";
import { printingMatches, savedArtwork } from "./printingMatches";
import { PrintingNotice } from "./PrintingNotice";
import verified from "./verifiedArt.json";

const catalogData = {
  sets: [
    ["Brilliant Stars Trainer Gallery", 0],
    ["VMAX Climax", 1],
  ],
  cards: [
    [264218, "Eevee", 0, "TG11", 0, 0],
    [571462, "Eevee", 1, "210", 0, 0],
  ],
  rarities: ["Rare"],
};
const cat = parseCatalog(catalogData);
const en = catalogLiveCard(cat, cat.byPid.get(264218) ?? fail());
const jp = testCard({
  lang: "JP",
  set: "VMAX Climax",
  name: "Eevee",
  number: "210",
  tcgProduct: 571462,
  collections: ["Space"],
  status: "got",
});
function fail(): never {
  throw new Error("fixture is missing");
}
const gem = (id: string) => gems.find((g) => g.id === "gem:CBB2C-" + id) ?? fail();
const cn = testCard({
  lang: "CN",
  name: "Umbreon",
  number: "06 10/15",
  variant: "★ · Master Ball",
  set: "Gem Pack Vol. 2",
  collections: ["Night"],
});
const fromLive = vi.fn(() => Promise.resolve(false));
vi.mock("./api", () => ({ useCards: () => ({ cards: [jp] }) }));
vi.mock("./create", () => ({ useAddCards: () => ({ fromLive }) }));
vi.mock("~/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function render(ui: ReactElement) {
  const client = new QueryClient();
  return mount(ui, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}
it("shows the existing unlinked printing as soon as its catalog arrives", async () => {
  const cards = [testCard({ name: "Eevee", number: "TG11", set: en.set, collections: ["Space"] })];
  const target = catalogLiveCard(cat, cat.byPid.get(571462) ?? fail());
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify(catalogData)));
  const view = render(<PrintingNotice cards={cards} candidate={target} collection="Space" />);
  expect(screen.queryByRole("status")).toBeNull();

  await screen.findByText("Same art in Space · Want");
  screen.getByText("EN · Brilliant Stars Trainer Gallery #TG11");
  view.rerender(<PrintingNotice cards={cards} candidate={target} collection="Chase" catalog={cat} />);
  screen.getByText("Same art elsewhere · Want · Space");
});
it("matches only checked CN finishes and preserves alternate printing IDs in both directions", () => {
  expect(printingMatches([cn], gem("0602"), "Night")[0]).toMatchObject({
    alternate: true,
    here: true,
    status: "Want",
    detail: "CN · Gem Pack Vol. 2 #06 10/15 · ★ · Master Ball",
  });
  expect(printingMatches([cn], gem("0610"), "Night")[0]?.alternate).toBe(false);
  expect(printingMatches([cn], gem("0601"), "Night")).toEqual([]);
  expect(printingMatches([cn], gem("0615"), "Night")).toEqual([]);
  expect(printingMatches([{ ...cn, variant: "● · Type" }], gem("0602"), "Night")).toEqual([]);
  expect(savedArtwork([cn], gem("0602"))).toBe(true);
  expect(savedArtwork([cn], gem("0601"))).toBe(false);
  expect(savedArtwork([testCard({ tcgProduct: 226438 })], gem("0301"))).toBe(true);
  expect(savedArtwork([testCard({ tcgProduct: 226438 })], gem("0302"))).toBe(false);
});
it("checks all verified Gem keys against the exact checklist, without reusing any entry", () => {
  const checklist = new Set(gems.map(gemKey));
  const ids = verified.flat();
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.filter((k) => typeof k === "string" && !checklist.has(k))).toEqual([]);
});
it("keeps exact, alternate, self, nonmatching art and manual input distinct even without prices", () => {
  const fields = { lang: "EN" as const, name: en.name, set: en.set, number: en.number, variant: "" };
  const exact = testCard({ ...fields, id: "en", tcgProduct: 264218, collections: ["Ocean"] });
  expect(printingMatches([jp], fields, "Space", cat)[0]?.alternate).toBe(true);
  expect(printingMatches([jp], { ...fields, number: "" }, "Space", cat)).toEqual([]);
  expect(printingMatches([jp], { ...en, pid: 726565 }, "Space")).toEqual([]);
  expect(printingMatches([jp], jp, "Space")).toEqual([]);
  expect(printingMatches([jp, exact], en, "Space").map((m) => m.alternate)).toEqual([true, false]);
  expect(printingMatches([jp, exact], en, "Ocean").map((m) => m.alternate)).toEqual([false, true]);
  expect(savedArtwork([testCard({ tcgProduct: 485083 })], 263857)).toBe(true);
});
it("updates immediately when the destination or the list snapshot changes", () => {
  const view = render(<PrintingNotice cards={[jp]} candidate={en} collection="Space" />);
  screen.getByText("Same art in Space · Got");
  view.rerender(<PrintingNotice cards={[jp]} candidate={en} collection="Other" />);
  screen.getByText("Same art elsewhere · Got · Space");
  view.rerender(<PrintingNotice cards={[]} candidate={en} collection="Other" />);
  expect(screen.queryByRole("status")).toBeNull();
});
it("scanner review shows the alternate without writing and still submits the chosen EN product only", () => {
  const view = (coll: string) => (
    <CatalogTiles reviewFirst cat={cat} rows={cat.cards} coll={coll} addAs="want" />
  );
  const { rerender } = render(view("Other"));
  fireEvent.click(screen.getByText(/Review printing/));
  screen.getByText("Same art elsewhere · Got · Space");
  rerender(view("Space"));
  screen.getByText("Same art in Space · Got");
  expect(fromLive).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Add to Want"));
  expect(fromLive).toHaveBeenCalledExactlyOnceWith(en, "want", "Space");
});
it("keeps a named pattern finish visible, even with an empty saved variant", () => {
  const replica = testCard({ name: "Choice Belt (World Championships)", tcgProduct: 485083, number: "135" });
  const base = { ...en, name: "Choice Belt", pid: 263857 };
  expect(printingMatches([replica], base, "")[0]?.detail).toContain("World Championships");
});
