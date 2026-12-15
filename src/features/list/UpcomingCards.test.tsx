import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { UpcomingCards } from "./UpcomingCards";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function enter(name: string, source = "") {
  fireEvent.change(screen.getByLabelText("Card name"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Set name"), { target: { value: "New Set" } });
  fireEvent.change(screen.getByLabelText("Number (optional)"), { target: { value: "#12" } });
  fireEvent.change(screen.getByLabelText("Source or image link (optional)"), { target: { value: source } });
  const form = screen.getByRole("button", { name: "Save upcoming card" }).closest("form");
  if (!form) throw new Error("Missing upcoming card form");
  fireEvent.submit(form);
}

it("saves an unofficial card, persists it after reopening, and only removes after confirmation", () => {
  const view = render(<UpcomingCards onBack={vi.fn()} />);
  enter("Pikachu", "https://example.test/reveal");
  view.unmount();
  render(<UpcomingCards onBack={vi.fn()} />);
  expect(screen.getByText("Pikachu")).toBeTruthy();
  expect(screen.getByText("Unofficial")).toBeTruthy();
  expect(screen.getByText("New Set · #12")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open source" }).getAttribute("href")).toBe(
    "https://example.test/reveal",
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove Pikachu" }));
  expect(screen.getByText("Pikachu")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove" }));
  expect(screen.queryByText("Pikachu")).toBeNull();
});

it("rejects unsafe URLs and case-insensitive duplicates", () => {
  render(<UpcomingCards onBack={vi.fn()} />);
  enter("Pikachu", "javascript:alert(1)");
  expect(screen.getByRole("alert").textContent).toContain("HTTPS");
  expect(screen.queryByText("Pikachu")).toBeNull();
  enter("Pikachu");
  enter("PIKACHU");
  expect(screen.getByRole("alert").textContent).toContain("already");
  expect(screen.getAllByText("Unofficial")).toHaveLength(1);
});

vi.mock("~/features/cards/api", () => ({
  useCards: () => ({ cards: [] }),
  useCardWrites: () => ({}),
}));
vi.mock("~/features/cards/priceCheck", () => ({ usePriceCheck: () => vi.fn() }));
vi.mock("~/features/catalog/catalog", () => ({ useCatalog: () => ({}) }));
vi.mock("./CatalogTiles", () => ({ CatalogTiles: () => null }));
vi.mock("./useActiveCollection", () => ({ useActiveCollection: () => null }));
vi.mock("~/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("~/ui/Sheet", () => ({
  Sheet: ({ children }: { children: import("react").ReactNode }) => <div>{children}</div>,
  SheetHead: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

it("opens through the Add sheet, saves a card, and returns to catalog search", async () => {
  const { AddSheet } = await import("./AddSheet");
  render(<AddSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Add or manage upcoming cards" }));
  expect(screen.getByRole("heading", { name: "Upcoming cards" })).toBeTruthy();
  enter("Pikachu");
  expect(screen.getByText("Pikachu")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back to card search" }));
  expect(screen.getByRole("heading", { name: "Add a card" })).toBeTruthy();
});
