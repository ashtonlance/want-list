import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseCard } from "~/features/cards/parse";
import type { Card } from "~/features/cards/types";
import { TradeView } from "./TradeView";
import { tradeShortlist } from "./shortlistStore";

const state = vi.hoisted(() => ({
  cards: [] as Card[],
  loaded: true,
  online: true,
  canWrite: true,
  update: vi.fn(),
  toast: vi.fn(),
  toastUndo: vi.fn(),
  enlarge: vi.fn(),
}));

vi.mock("~/features/cards/api", () => ({
  useCards: () => ({ cards: state.cards, loaded: state.loaded, failed: false, retry: vi.fn() }),
  useCardWrites: () => ({ update: state.update }),
}));
vi.mock("~/features/auth/AuthProvider", () => ({ useAuth: () => ({ canWrite: state.canWrite }) }));
vi.mock("../binders/useBinders", () => ({ useBinders: () => ({ binders: [] }) }));
vi.mock("~/lib/online", () => ({ useOnline: () => state.online }));
vi.mock("~/ui/Toast", () => ({ useToast: () => ({ toast: state.toast, toastUndo: state.toastUndo }) }));
vi.mock("~/ui/Lightbox", () => ({ usePhotoGrid: () => () => state.enlarge }));

const gengar = parseCard("gengar", {
  name: "Gengar",
  set: "Darkness",
  number: "016/099",
  lang: "JP",
  variant: "Reverse Holofoil",
  tcgProduct: 123456,
  ask: { kind: "market", amount: 19.5 },
});
const owned = { ...gengar, id: "owned", name: "Raichu", status: "got" as const };

beforeEach(() => {
  state.cards = [gengar, owned];
  state.loaded = true;
  state.online = true;
  state.canWrite = true;
  tradeShortlist.set([]);
  localStorage.clear();
  vi.clearAllMocks();
});

afterEach(cleanup);

function chooseGengar() {
  fireEvent.click(screen.getByRole("button", { name: "Choose cards" }));
  expect(screen.queryByText("Raichu")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Pin Gengar/ }));
  fireEvent.click(screen.getByRole("button", { name: "Done · 1 pinned" }));
}

it("pins wanted printings, opens big art and keeps the shortlist readable with no live data", () => {
  const view = render(<TradeView />);
  chooseGengar();
  expect(localStorage.getItem("wl-trade-shortlist:v1")).toContain("016/099");
  fireEvent.click(screen.getByRole("button", { name: /Enlarge Gengar/ }));
  expect(state.enlarge).toHaveBeenCalledOnce();

  state.loaded = false;
  state.cards = [];
  state.online = false;
  view.rerender(<TradeView />);
  expect(screen.getByText("JP · Darkness · #016/099 · Reverse Holofoil")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Mark Got" }).disabled).toBe(true);
  expect(state.update).not.toHaveBeenCalled();
});

it("writes only Got status and supports undo without replacing the document", async () => {
  const view = render(<TradeView />);
  chooseGengar();
  state.update.mockImplementation((match: Card, build: (card: Card) => Partial<Card> | null) => {
    const current = state.cards.find((card) => card.id === match.id);
    if (!current) throw new Error("Missing test card");
    const patch = build(current);
    expect(Object.keys(patch ?? {})).toEqual(["status"]);
    state.cards = state.cards.map((card) => (card.id === match.id ? { ...card, ...patch } : card));
    return Promise.resolve("saved");
  });
  fireEvent.click(screen.getByRole("button", { name: "Mark Got" }));
  await waitFor(() => expect(state.toastUndo).toHaveBeenCalledOnce());
  expect(state.cards[0]?.status).toBe("got");
  expect(tradeShortlist.get()).toHaveLength(0);
  const undo = state.toastUndo.mock.calls[0]?.[1] as () => void;
  await act(async () => {
    undo();
    await Promise.resolve();
  });
  expect(state.cards[0]?.status).toBe("want");
  expect(tradeShortlist.get()).toHaveLength(1);
  view.rerender(<TradeView />);
  expect(screen.getByRole("button", { name: /Enlarge Gengar/ })).toBeTruthy();
});

it("does not write for a visitor, who can still keep a local shortlist", () => {
  state.canWrite = false;
  render(<TradeView />);
  chooseGengar();
  expect(screen.queryByRole("button", { name: "Mark Got" })).toBeNull();
  expect(state.update).not.toHaveBeenCalled();
});
