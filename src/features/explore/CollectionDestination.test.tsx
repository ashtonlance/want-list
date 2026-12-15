import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CollectionDestination } from "./CollectionDestination";

const mock = vi.hoisted(() => ({
  names: ["Zebra", "apple", "Spooky"],
  fail: false,
  saveMany: vi.fn(() => Promise.resolve()),
  addCard: vi.fn(),
}));
vi.mock("~/features/cards/api", () => ({
  useCards: () => ({ cards: [], loaded: true }),
  useCardWrites: () => ({ saveMany: mock.saveMany }),
}));
vi.mock("~/features/auth/AuthProvider", () => ({ useAuth: () => ({ markReadOnly: vi.fn() }) }));
vi.mock("~/ui/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("~/data/docs", () => ({
  WriteError: class extends Error {},
  writeFailure: (_: unknown, message: string) => message,
  fetchDocs: (table: string) =>
    Promise.resolve(table === "layouts" ? [{ id: "meta:collections", data: { names: mock.names } }] : []),
  setDoc: (_table: string, _id: string, data: { names: string[] }) => {
    if (mock.fail) return Promise.reject(new Error("offline"));
    mock.names = data.names;
    return Promise.resolve();
  },
  updateDoc: vi.fn(),
  mergeDoc: vi.fn(),
  deleteDoc: vi.fn(),
}));
afterEach(() => {
  cleanup();
  mock.names = ["Zebra", "apple", "Spooky"];
  mock.fail = false;
  mock.saveMany.mockClear();
  mock.addCard.mockClear();
});
async function start(initial = "") {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CollectionDestination cardName="Eevee" initial={initial} disabled={false}>
        {(collection, editing) => (
          <button
            disabled={editing}
            onClick={() => {
              mock.addCard(collection);
            }}
          >
            Want it
          </button>
        )}
      </CollectionDestination>
    </QueryClientProvider>,
  );
  const pick = screen.getByRole<HTMLSelectElement>("combobox", { name: "Collection for Eevee" });
  await waitFor(() => expect(within(pick).getAllByRole("option")).toHaveLength(4));
  return pick;
}
const options = (pick: HTMLSelectElement) => [...pick.options].map((o) => o.text);

it("sorts legacy names A–Z and creates/selects a collection without adding the card", async () => {
  const pick = await start();
  expect(options(pick)).toEqual(["No collection", "apple", "Spooky", "Zebra"]);
  fireEvent.click(screen.getByRole("button", { name: "New collection" }));
  fireEvent.change(screen.getByRole("textbox", { name: "New collection name" }), {
    target: { value: "  Cozy  " },
  });
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Want it" }).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Create collection" }));
  await waitFor(() => expect(pick.value).toBe("Cozy"));
  expect(options(pick)).toEqual(["No collection", "apple", "Cozy", "Spooky", "Zebra"]);
  expect(mock.addCard).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Want it" }));
  expect(mock.addCard).toHaveBeenCalledWith("Cozy");
});

it("renames the current destination and keeps editing on a failed save", async () => {
  const pick = await start("Zebra");
  fireEvent.click(screen.getByRole("button", { name: "Rename collection" }));
  const name = screen.getByRole<HTMLInputElement>("textbox", { name: "New name for collection" });
  expect(name.value).toBe("Zebra");
  fireEvent.change(name, { target: { value: "Forest" } });
  mock.fail = true;
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save name" }).disabled).toBe(false),
  );
  expect(pick.value).toBe("Zebra");
  expect(name.value).toBe("Forest");
  mock.fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await waitFor(() => expect(pick.value).toBe("Forest"));
  expect(options(pick)).toEqual(["No collection", "apple", "Forest", "Spooky"]);
  expect(mock.addCard).not.toHaveBeenCalled();
});
