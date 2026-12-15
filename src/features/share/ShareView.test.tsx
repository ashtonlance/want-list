import { createMemoryHistory, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { testCard } from "~/features/cards/testCard";
import type { Card } from "~/features/cards/types";
import { routeTree } from "~/routeTree.gen";
import { ShareView } from "./ShareView";

const mock = vi.hoisted(() => ({ cards: [] as Card[] }));
vi.mock("~/features/cards/api", () => ({
  useCards: () => ({ cards: mock.cards, loaded: true, failed: false }),
}));
vi.mock("~/app/Shell", () => ({ Shell: Outlet }));
vi.mock("~/ui/Lightbox", () => ({ usePhotoGrid: () => () => undefined }));
vi.mock("~/lib/scroll", () => ({ useScrollRestoration: vi.fn() }));

const market = (amount: number) => ({
  market: amount,
  low: null,
  sub: "Holofoil",
  productId: 112,
  asOf: "",
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mock.cards = [];
});

it("features one priority, keeps the others, and filters the scoped public gift list by budget", () => {
  mock.cards = [
    testCard({
      id: "aa",
      name: "Gengar",
      set: "Fossil",
      number: "5/62",
      lang: "JP",
      variant: "Holofoil",
      priority: true,
      tcg: market(12),
      collections: ["Gifts"],
    }),
    testCard({
      id: "bb",
      name: "Mew",
      priority: true,
      tcg: market(40),
      collections: ["Gifts"],
    }),
    testCard({
      id: "cc",
      name: "Snorlax",
      collections: ["Gifts"],
      deal: {
        site: "eBay",
        seller: "",
        condition: "",
        url: "https://ebay.com/itm/12",
        price: 5,
        shipping: 3,
        total: 8,
        checkedAt: "",
      },
    }),
    testCard({ id: "dd", name: "Eevee", collections: ["Gifts"] }),
    testCard({ id: "ee", name: "Pikachu", collections: ["Other"], tcg: market(2) }),
    testCard({ id: "ff", name: "Ditto", status: "got", collections: ["Gifts"], tcg: market(2) }),
  ];

  render(<ShareView coll="Gifts" />);
  const featured = screen.getByRole("heading", { name: "Most wanted" }).closest("article");
  expect(featured).not.toBeNull();
  expect(featured?.textContent).toContain("Japanese · Fossil · #5/62");
  expect(featured?.textContent).toContain("Holofoil");
  expect(featured?.textContent).toContain("Market estimate");
  expect(within(screen.getByRole("region", { name: "More priority picks" })).getByText("Mew")).toBeTruthy();
  expect(screen.getByText("No price yet")).toBeTruthy();
  expect(screen.queryByText("Ditto")).toBeNull();
  expect(screen.queryByText("Pikachu")).toBeNull();

  const cap = screen.getByRole("button", { name: "Up to $10" });
  fireEvent.click(cap);
  expect(cap.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("status").textContent).toBe("1 card up to $10");
  expect(screen.queryByRole("heading", { name: "Most wanted" })).toBeNull();
  expect(screen.getByText("Shipped deal")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Shop for Snorlax/ }).getAttribute("href")).toBe(
    "https://ebay.com/itm/12",
  );
  expect(screen.queryByText("Eevee")).toBeNull();
  expect(screen.queryByRole("button", { name: /sign in|add|edit/i })).toBeNull();
});

it("loads a collection share URL and clears an empty budget without changing its scope", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  mock.cards = [
    testCard({ id: "a", name: "Mew", tcg: market(12), collections: ["Gifts & trades"] }),
    testCard({ id: "b", name: "Mewtwo", tcg: market(3), collections: ["Other"] }),
  ];
  const router = createRouter({
    routeTree,
    basepath: "/want-list",
    history: createMemoryHistory({ initialEntries: ["/want-list/share/?c=Gifts%20%26%20trades"] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByText("Gifts & trades");
  fireEvent.click(screen.getByRole("button", { name: "Up to $10" }));
  expect(screen.getByText("No cards with a known price fit this budget.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "See all cards" }));
  expect(screen.getByRole("button", { name: "Any budget" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Gifts & trades")).toBeTruthy();
  expect(screen.queryByText("Mewtwo")).toBeNull();
  expect(screen.getByText("Mew")).toBeTruthy();
});
