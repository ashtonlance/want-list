import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { parseCatalog, browseSetKey } from "~/features/catalog/catalog";
import type { Binder } from "~/features/binders/types";
import { parseCard } from "~/features/cards/parse";
import { SetChecklist } from "./SetChecklist";

const mock = vi.hoisted(() => ({
  canWrite: false,
  cantEdit: true,
  local: true,
  open: vi.fn(),
  navigate: vi.fn(() => Promise.resolve()),
  save: vi.fn<(_: Binder, message?: string) => Promise<boolean>>(() => Promise.resolve(true)),
}));
const catalog = parseCatalog({
  sets: [["Sample", 0, "2025-01-01"]],
  rarities: ["Common", "Secret Rare"],
  cards: [
    [101, "Pikachu", 0, "1", 0, 1.25],
    [102, "Eevee", 0, "2", 0, 2.5],
    [103, "Mew", 0, "3", 1, 3],
    [104, "Eevee (Master Ball Pattern)", 0, "2", 0, 4],
  ],
});
const owned = parseCard("ours", { tcgProduct: 101, status: "got", lang: "EN" });
const set = {
  key: browseSetKey("Sample", false),
  name: "Sample",
  jp: false,
  released: true,
  date: "2025-01-01",
  count: 4,
};
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mock.navigate }));
vi.mock("~/app/overlayNav", () => ({ useOverlayNav: () => ({ open: mock.open }) }));
vi.mock("~/features/cards/api", () => ({
  useCards: () => ({ cards: [owned], loaded: true, failed: false, retry: vi.fn() }),
}));
vi.mock("~/features/binders/useBinders", () => ({
  useBinders: () => ({ local: mock.local, save: mock.save }),
}));
vi.mock("~/features/auth/AuthProvider", () => ({
  useAuth: () => ({ ready: true, canWrite: mock.canWrite, cantEdit: mock.cantEdit }),
}));
vi.mock("~/ui/Sheet", () => ({
  Sheet: ({ label, children }: { label: string; children: ReactNode }) => (
    <div role="dialog" aria-label={label}>
      {children}
    </div>
  ),
  SheetHead: ({ title }: { title: string }) => <h2>{title}</h2>,
}));
afterEach(() => {
  cleanup();
  mock.save.mockReset().mockResolvedValue(true);
  mock.open.mockClear();
  mock.navigate.mockClear();
  mock.local = true;
  mock.canWrite = false;
  mock.cantEdit = true;
});

function launch(overrides: Partial<typeof set> = {}) {
  render(<SetChecklist catalog={catalog} set={{ ...set, ...overrides }} />);
  fireEvent.click(screen.getByRole("button", { name: "Checklist" }));
  return screen.getByRole("dialog", { name: "Set checklist" });
}

it("starts missing-only, keeps separate totals, and routes exact printings to standard card details", () => {
  const sheet = launch();
  expect(within(sheet).getByText("1 / 2 owned")).toBeTruthy();
  expect(within(sheet).getByRole("heading", { name: /Secret rares/ })).toBeTruthy();
  expect(within(sheet).getByRole("heading", { name: /Variants/ })).toBeTruthy();
  expect(within(sheet).queryByRole("button", { name: /Pikachu/ })).toBeNull();
  fireEvent.click(within(sheet).getByText("All printings"));
  fireEvent.click(within(sheet).getByRole("button", { name: /Pikachu/ }));
  expect(mock.open).toHaveBeenCalledWith({ live: "cat:101" });
  expect(mock.save).not.toHaveBeenCalled();
});

it("previews a device-only binder, then saves all missing exact catalog slots in one action", async () => {
  const sheet = launch();
  fireEvent.click(within(sheet).getByRole("button", { name: "Make binder from missing cards" }));
  expect(within(sheet).getByText(/Saved on this device/)).toBeTruthy();
  expect(mock.save).not.toHaveBeenCalled();
  const form = within(sheet).getByRole("button", { name: "Make binder" }).closest("form");
  if (!form) throw new Error("Missing new binder form");
  fireEvent.submit(form);
  await waitFor(() => expect(mock.navigate).toHaveBeenCalledWith({ to: "/binders" }));
  expect(mock.save).toHaveBeenCalledTimes(1);
  const [saved] = mock.save.mock.calls[0] ?? [];
  expect(saved?.name).toBe("Sample (EN)");
  expect(saved?.slots.map((slot) => (slot?.k === "w" ? slot.pid : null)).filter(Boolean)).toEqual([
    102, 103, 104,
  ]);
  expect(saved?.slots[0]).toEqual({
    k: "w",
    pid: 102,
    n: "Eevee",
    jp: false,
    m: 2.5,
    no: "2",
    s: "Sample",
    r: "Common",
  });
});

it("blocks binder writes when access could not be established", () => {
  mock.local = false;
  mock.cantEdit = false;
  const sheet = launch();
  expect(
    within(sheet).getByRole<HTMLButtonElement>("button", { name: "Make binder from missing cards" }).disabled,
  ).toBe(true);
  expect(mock.save).not.toHaveBeenCalled();
});

it("does not turn upcoming previews into checklist or binder rows", () => {
  const sheet = launch({ released: false, date: "2099-02-06" });
  expect(within(sheet).getByText(/checklist opens at release/)).toBeTruthy();
  expect(within(sheet).queryByRole("button", { name: /make binder/i })).toBeNull();
});
