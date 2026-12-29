import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Doc } from "~/data/docs";
import { LOCAL_KEY } from "~/features/upcoming/model";
import { UpcomingCards } from "./UpcomingCards";

const backend = vi.hoisted(() => ({ docs: new Map<string, Doc>(), canWrite: true }));
vi.mock("~/features/auth/AuthProvider", () => ({ useAuth: () => ({ canWrite: backend.canWrite }) }));
vi.mock("~/data/docs", () => ({
  fetchDocs: () => Promise.resolve([...backend.docs.values()]),
  setDoc: (_: string, id: string, data: Doc["data"]) => {
    backend.docs.set(id, { id, data });
    return Promise.resolve();
  },
  deleteDoc: (_: string, id: string) => {
    backend.docs.delete(id);
    return Promise.resolve();
  },
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  backend.docs.clear();
  backend.canWrite = true;
});

function start(children = <UpcomingCards onBack={vi.fn()} />) {
  return render(<QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>);
}

async function enter(name: string, source = "") {
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Preview public card" });
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.change(screen.getByLabelText("Card name"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Set name"), { target: { value: "New Set" } });
  fireEvent.change(screen.getByLabelText("Number (optional)"), { target: { value: "#12" } });
  fireEvent.change(screen.getByLabelText("Public source link (optional)"), { target: { value: source } });
  fireEvent.change(screen.getByLabelText("Public image URL"), {
    target: { value: "https://example.test/exact.jpg" },
  });
  fireEvent.click(screen.getByLabelText("This image shows the exact printing in the selected language"));
  const form = button.closest("form");
  if (!form) throw new Error("Missing upcoming card form");
  fireEvent.submit(form);
  expect(backend.docs.size).toBe(0);
  const confirm = screen.queryByRole("button", { name: "Publish to Explore" });
  if (confirm) fireEvent.click(confirm);
}

it("publishes for other browsers to read and only removes after confirmation", async () => {
  const first = start();
  await enter("Pikachu", "https://example.test/reveal");
  await waitFor(() => expect(backend.docs.size).toBe(1));
  first.unmount();
  const second = start();
  expect(await screen.findByText("Pikachu")).toBeTruthy();
  expect(screen.getByText("Unofficial")).toBeTruthy();
  expect(screen.getByText("New Set · #12")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove Pikachu" }));
  expect(backend.docs.size).toBe(1);
  fireEvent.click(screen.getByRole("button", { name: "Confirm remove" }));
  await waitFor(() => expect(backend.docs.size).toBe(0));
  second.unmount();
});

it("does not autopublish saved drafts and rejects invalid links", async () => {
  localStorage.setItem(LOCAL_KEY, JSON.stringify([{ name: "Draft", set: "Next", number: "", source: "" }]));
  start();
  expect(screen.getByText("Draft · Next")).toBeTruthy();
  expect(backend.docs.size).toBe(0);
  await enter("Pikachu", "javascript:alert(1)");
  expect(screen.getByRole("alert").textContent).toContain("HTTPS");
  expect(backend.docs.size).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Review draft" }));
  expect(screen.getByLabelText<HTMLInputElement>("Card name").value).toBe("Draft");
  expect(backend.docs.size).toBe(0);
});

it("offers no write controls to a visitor", async () => {
  backend.canWrite = false;
  start();
  expect(await screen.findByText("Sign in as an editor to publish.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Preview public card" })).toBeNull();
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

it("opens the shared publisher through the Add sheet", async () => {
  const { AddSheet } = await import("./AddSheet");
  start(<AddSheet onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Manage upcoming cards" }));
  expect(screen.getByRole("heading", { name: "Upcoming cards" })).toBeTruthy();
  await enter("Pikachu");
  expect(await screen.findByText("Pikachu")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back to card search" }));
  expect(screen.getByRole("heading", { name: "Add a card" })).toBeTruthy();
});
