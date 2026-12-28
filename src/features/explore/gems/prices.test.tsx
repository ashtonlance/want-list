import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import snapshot from "../../../../public/gem-prices.json";
import { testCard } from "~/features/cards/testCard";
import { gems } from "./catalog";
import { GemPrices } from "./GemPrices";
import { gemIdentity, parseGuide } from "./prices";

const saved = testCard({
  name: "Umbreon",
  set: "Gem Pack Vol. 2",
  lang: "CN",
  number: "06 10/15",
  variant: "★ · Master Ball",
});
const client = new QueryClient();
afterEach(() => {
  cleanup();
  client.clear();
  vi.unstubAllGlobals();
});

it("covers each released collector number once with a distinct product and no preview guesses", () => {
  const { items } = parseGuide(snapshot);
  expect(Object.keys(items)).toHaveLength(1175);
  expect(new Set(Object.values(items).map((p) => p.product)).size).toBe(1175);
  for (const card of gems) {
    const identity = gemIdentity(card);
    if (!identity) throw Error(card.id);
    const quote = items[identity.key];
    if (card.gem.preview) expect(quote).toBeUndefined();
    else {
      expect(quote?.average).toBeGreaterThan(0);
      expect(quote?.low).toBeGreaterThan(0);
    }
  }
});

it("distinguishes interleaved Vol. 2 illustrations, other finishes, languages and set changes", () => {
  const { items } = parseGuide(snapshot);
  const lookup = (patch: Partial<typeof saved>) => items[gemIdentity({ ...saved, ...patch })?.key ?? ""];
  expect(lookup({})?.product).toBe(825389);
  expect(lookup({ number: "06 09/15" })?.product).toBe(825383);
  expect(lookup({ variant: "● · Poké Ball" })).toBeUndefined();
  expect(lookup({ set: "Gem Pack Vol. 1" })).toBeUndefined();
  expect(lookup({ lang: "JP" })).toBeUndefined();
  expect(lookup({ lang: "EN" })).toBeUndefined();
  expect(lookup({ number: "06" })).toBeUndefined();
  expect(lookup({ name: "Umbreon V" })).toBeUndefined();
});

it("keeps missing, invalid and mixed-currency values out of the guide", () => {
  const valid = {
    source: "Cardmarket",
    currency: "EUR",
    asOf: snapshot.asOf,
    items: { "CBB1C a": [7, "holo", 0, 0.55], "CBB1C b": [8, "standard", 2, -1] },
  };
  expect(parseGuide(valid).items).toEqual({
    "CBB1C a": { product: 7, average: null, low: 0.55 },
    "CBB1C b": { product: 8, average: 2, low: null },
  });
  expect(() => parseGuide({ ...valid, currency: "USD" })).toThrow();
  expect(() => parseGuide({ ...valid, asOf: "bad" })).toThrow();
});

it("checks the latest guide from a saved card without writing or sending card information", async () => {
  const key = gemIdentity(saved)?.key ?? "";
  const reply = (average: number) =>
    Response.json({
      source: "Cardmarket",
      currency: "EUR",
      asOf: snapshot.asOf,
      items: { [key]: [825389, "holo", average, 0.19] },
    });
  const get = vi.fn().mockResolvedValueOnce(reply(0.59)).mockResolvedValueOnce(reply(0.62));
  vi.stubGlobal("fetch", get);
  render(
    <QueryClientProvider client={client}>
      <GemPrices card={{ ...saved, status: "got" }} />
    </QueryClientProvider>,
  );
  await screen.findByText("€0.59");
  expect(screen.getByText("€0.19")).toBeTruthy();
  expect(screen.getByText("Cardmarket").getAttribute("href")).toContain("idProduct=825389");
  expect(decodeURIComponent(screen.getByText("eBay sold").getAttribute("href") ?? "")).toContain(
    'CBB2C "0610/15"',
  );
  fireEvent.click(screen.getByText("Check price"));
  await screen.findByText("€0.62");
  expect(get).toHaveBeenCalledTimes(2);
  expect(get).toHaveBeenLastCalledWith(
    import.meta.env.BASE_URL + "gem-prices.json",
    expect.objectContaining({ cache: "no-cache" }),
  );
});
