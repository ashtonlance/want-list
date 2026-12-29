import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import families from "~/features/explore/recs/families.json";
import species from "~/features/explore/recs/species.json";
import { speciesKey } from "~/features/explore/recs/taste";
import { PokemonSearch } from "./PokemonSearch";
import { pokemonSuggestions as suggest } from "./pokemonSuggestions";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});

it("covers the local evolution list and all eight branches of Eevee", () => {
  const ids = new Set(species.map(([name]) => speciesKey(name ?? "")));
  expect(ids.size).toBe(1025);
  expect(families.flat().filter((id) => !ids.has(id))).toEqual([]);
  expect(suggest("Eevee").map((s) => s.name)).toEqual([
    "Eevee",
    "Vaporeon",
    "Jolteon",
    "Flareon",
    "Espeon",
    "Umbreon",
    "Leafeon",
    "Glaceon",
    "Sylveon",
  ]);
  expect(suggest("Umbreon").map((s) => s.name)).toEqual(["Umbreon", "Eevee"]);
});
it("ranks names before relatives, separates corrections and leaves non-name searches alone", () => {
  expect(suggest("char").map((s) => s.name)).toEqual(
    expect.arrayContaining(["Charmander", "Charizard", "Charmeleon"]),
  );
  expect(
    suggest("mew")
      .slice(0, 2)
      .map((x) => x.name),
  ).toEqual(["Mew", "Mewtwo"]);
  expect(suggest("charmadner").map((s) => [s.name, s.kind])).toEqual([
    ["Charmander", "Close match"],
    ["Charmeleon", "Evolution line"],
    ["Charizard", "Evolution line"],
  ]);
  expect(suggest("charzard")[0]?.name).toBe("Charizard");
  expect(suggest("eevee", (name) => name === "Umbreon").map((s) => s.name)).toEqual(["Umbreon"]);
  for (const q of ["", "a", "151", "#025", "16/99", "Base Set", "https://example.org", "Eevee 120"])
    expect(suggest(q)).toEqual([]);
});
it.each([
  ["フシギダネ", "Bulbasaur"],
  ["イーブイ", "Eevee"],
  ["伊布", "Eevee"],
  ["月亮伊布", "Umbreon"],
  ["mr mime", "Mr. Mime"],
  ["flabébé", "Flabebe"],
  ["farfetchd", "Farfetch'd"],
  ["nidoran♀", "Nidoran F"],
  ["Hooh", "Ho-Oh"],
  ["Porygon2", "Porygon2"],
])("resolves %s into the printed catalog spelling", (query, value) => {
  expect(suggest(query)[0]?.value).toBe(value);
});
function Box({ submit }: { submit: () => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <PokemonSearch value={value} onValueChange={setValue} aria-label="Find" />
    </form>
  );
}
it("keeps raw text until an explicit choice, with keyboard navigation, blur and Escape", () => {
  Object.defineProperty(Element.prototype, "scrollIntoView", { value: vi.fn(), configurable: true });
  const submit = vi.fn();
  render(<Box submit={submit} />);
  const input = screen.getByRole<HTMLInputElement>("combobox");
  fireEvent.change(input, { target: { value: "eevee" } });
  expect(screen.getAllByRole("option")).toHaveLength(9);
  expect(input.hasAttribute("aria-activedescendant")).toBe(false);
  expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(true);
  expect(input.value).toBe("eevee");
  fireEvent.click(input);
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(document.getElementById(input.getAttribute("aria-activedescendant") ?? "")?.textContent).toContain(
    "Sylveon",
  );
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("Sylveon");
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.click(input);
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input.value).toBe("Sylveon");
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.click(input);
  fireEvent.blur(input);
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(submit).not.toHaveBeenCalled();
});
it("hides the popup during IME composition, then accepts a tap", () => {
  render(<Box submit={vi.fn()} />);
  const input = screen.getByRole<HTMLInputElement>("combobox");
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "伊布" } });
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.compositionEnd(input);
  fireEvent.click(screen.getByRole("option", { name: /Umbreon/ }));
  expect(input.value).toBe("Umbreon");
});

it("fits suggestions around a changing phone keyboard and releases the viewport on dismissal", () => {
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 600 });
  vi.stubGlobal("visualViewport", viewport);
  try {
    render(
      <main>
        <Box submit={vi.fn()} />
        <nav className="tabbar" />
      </main>,
    );
    const input = screen.getByRole("combobox");
    const tabs = screen.getByRole("navigation");
    vi.spyOn(tabs, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 550, 320, 50));
    fireEvent.change(input, { target: { value: "eevee" } });
    const list = screen.getByRole("listbox");
    const field = list.parentElement;
    if (!field) throw new Error("Missing field");
    vi.spyOn(field, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 172, 320, 44));
    viewport.height = 370;
    viewport.dispatchEvent(new Event("resize"));
    expect(list.style.getPropertyValue("--room")).toBe("144px");
    viewport.height = 266;
    viewport.dispatchEvent(new Event("resize"));
    expect(list.hasAttribute("data-above")).toBe(true);
    expect(list.style.getPropertyValue("--room")).toBe("162px");
    fireEvent.keyDown(input, { key: "Escape" });
    viewport.height = 600;
    viewport.dispatchEvent(new Event("resize"));
    expect(list.style.getPropertyValue("--room")).toBe("162px");
  } finally {
    vi.unstubAllGlobals();
  }
});
