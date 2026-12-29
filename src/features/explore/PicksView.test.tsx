import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { parsePick } from "./picks";
import { PicksView } from "./PicksView";
import { shownStore } from "./recs/shown";

const { feed, search } = vi.hoisted(() => ({ feed: vi.fn(), search: { coll: "Ocean" } }));
vi.mock("./usePicks", () => ({ usePicks: feed }));
vi.mock("./usePickStatus", () => ({ usePickStatus: () => vi.fn() }));
vi.mock("./live", () => ({ useLiveCards: () => ({ map: new Map() }) }));
vi.mock("./gems/prices", () => ({ useGemPrices: () => ({}) }));
vi.mock("~/features/catalog/catalog", () => ({ useCatalog: () => ({}) }));
vi.mock("~/features/cards/api", () => ({ useCards: () => ({ cards: [] }) }));
vi.mock("~/features/cards/create", () => ({ useAddCards: () => ({}) }));
vi.mock("~/features/auth/AuthProvider", () => ({ useAuth: () => ({ canWrite: false }) }));
vi.mock("~/app/overlayNav", () => ({ useOverlayNav: () => ({}) }));
vi.mock("~/ui/Lightbox", () => ({ usePhotoFeed: () => vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => search,
}));
vi.mock("./ExCard", () => ({
  PriceTag: () => null,
  PassButton: () => null,
  QuickWant: () => null,
  AddedMark: () => null,
  ExCard: ({ sr }: { sr: string }) => <div className="ex-card" data-sr={sr} />,
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the same grid through pagination and pins the page before a fast scroll settles", () => {
  let load: () => void = () => {
    throw new Error("Missing page sentinel");
  };
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      fire: (entries: { isIntersecting: boolean }[]) => void;
      constructor(fire: (entries: { isIntersecting: boolean }[]) => void) {
        this.fire = fire;
      }
      observe(node: Element) {
        if (node.classList.contains("lv-foot")) load = () => this.fire([{ isIntersecting: true }]);
      }
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    },
  );
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const page = (length: number) => {
    const picks = Array.from({ length }, (_, i) => ({
      ...parsePick("test" + String(i), {
        name: "Finneon",
        number: i + 1,
        coll: search.coll,
        tcgProduct: 9000000 + i,
      }),
      auto: true,
    }));
    feed.mockReturnValue({ picks, loaded: true, refilled: true, day: "2026-12-29" });
    return <PicksView />;
  };
  const view = render(page(36));
  const grid = () => view.container.querySelector('[data-scroll-key="picks:Ocean:"]');
  const first = grid();
  expect(first).toBeTruthy();
  for (const tile of view.container.querySelectorAll(".ex-card")) {
    vi.spyOn(tile, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 2000, 120, 200));
  }
  const before = shownStore.get().seen;
  expect(before).toHaveLength(12);
  act(() => load());
  expect(shownStore.get().order).toHaveLength(36);
  expect(shownStore.get().seen).toEqual(before);
  for (const n of [37, 44, 32]) {
    view.rerender(page(n));
    expect(grid()).toBe(first);
  }
  search.coll = "Forest";
  view.rerender(page(32));
  expect(first?.isConnected).toBe(false);
  expect(view.container.querySelector('[data-scroll-key="picks:Forest:"]')).toBeTruthy();
});
