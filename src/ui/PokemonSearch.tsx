import { useId, useMemo, useRef, useState, type ComponentProps } from "react";
import { ArrowDownRightIcon, SearchIcon } from "lucide-react";
import { cn } from "~/lib/utils";
import { SearchInput } from "./SearchInput";
import { pokemonSuggestions, type Suggestion } from "./pokemonSuggestions";

type Props = Omit<ComponentProps<typeof SearchInput>, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  onChoose?: (value: string) => void;
  available?: (name: string) => boolean;
};

// A phone keyboard can shrink the visual viewport without changing dvh. Bound
// the open menu to the space between its field and the keyboard or tab bar.
function fitSuggestions(list: HTMLUListElement | null) {
  const viewport = window.visualViewport;
  const field = list?.parentElement;
  const tabs = document.querySelector(".tabbar");
  if (!list || !viewport || !field || !tabs || !list.closest("main")) return;
  const fit = () => {
    const bottom = Math.min(viewport.offsetTop + viewport.height, tabs.getBoundingClientRect().top);
    const rect = field.getBoundingClientRect();
    const below = bottom - rect.bottom - 10;
    const above =
      rect.top -
      Math.max(viewport.offsetTop, document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0) -
      10;
    const flip = below < 100 && above > below;
    list.toggleAttribute("data-above", flip);
    list.style.setProperty("--room", `${Math.max(56, Math.floor(flip ? above : below))}px`);
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  };
  fit();
  viewport.addEventListener("resize", fit);
  viewport.addEventListener("scroll", fit);
  window.addEventListener("scroll", fit, { passive: true });
  return () => {
    viewport.removeEventListener("resize", fit);
    viewport.removeEventListener("scroll", fit);
    window.removeEventListener("scroll", fit);
  };
}

/** Keep focus in the field and leave Enter to the form until a row is highlighted. */
export function PokemonSearch({ value, onValueChange, onChoose, available, wrapClassName, ...props }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [composing, setComposing] = useState(false);
  const rows = useMemo(
    () => (open && !composing ? pokemonSuggestions(value, available) : []),
    [value, open, composing, available],
  );
  const expanded = rows.length > 0;
  function show(next: boolean) {
    setActive(-1);
    setOpen(next);
  }
  function choose(row: Suggestion) {
    show(false);
    (onChoose ?? onValueChange)(row.value);
    box.current?.querySelector("input")?.blur();
  }
  function move(next: number) {
    setActive(next);
    document.getElementById(id + "-" + String(next))?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div ref={box} className={cn("relative min-w-0", wrapClassName)}>
      <SearchInput
        {...props}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        aria-activedescendant={rows[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        autoCorrect="off"
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onFocus={() => show(true)}
        onClick={() => show(true)}
        onBlur={() => show(false)}
        onChange={(e) => {
          show(true);
          onValueChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || composing) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!expanded) {
              if (!open && pokemonSuggestions(value, available).length) {
                e.preventDefault();
                show(true);
              }
              return;
            }
            e.preventDefault();
            move(
              e.key === "ArrowDown" ? (active + 1) % rows.length : active <= 0 ? rows.length - 1 : active - 1,
            );
          } else if (expanded && e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            show(false);
          } else if (e.key === "Enter") {
            const row = rows[active];
            if (row) {
              e.preventDefault();
              choose(row);
            } else show(false);
          } else if (e.key === "Tab") show(false);
        }}
      />
      {expanded ? (
        <ul
          ref={fitSuggestions}
          role="listbox"
          id={id}
          aria-label="Pokémon suggestions"
          className="absolute top-full left-0 z-40 mt-1.5 max-h-[min(36dvh,20rem,var(--room,20rem))] data-above:top-auto data-above:bottom-full data-above:mb-1.5 w-full max-w-md min-w-[min(18rem,calc(100vw-3rem))] list-none overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          onMouseDown={(e) => e.preventDefault()}
        >
          {rows.map((row, i) => {
            const related = row.kind === "Evolution line";
            const firstRelated = related && i > 0 && rows[i - 1]?.kind !== row.kind;
            const Icon = related ? ArrowDownRightIcon : SearchIcon;
            return (
              <li
                role="option"
                key={row.name}
                id={`${id}-${i}`}
                aria-selected={active === i}
                className={cn(
                  "flex min-h-11 cursor-pointer touch-pan-y items-center gap-2 rounded-sm px-2.5 text-sm select-none hover:bg-secondary aria-selected:bg-secondary aria-selected:font-semibold",
                  firstRelated && "mt-1 border-t border-border",
                )}
                onClick={() => choose(row)}
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {row.name}
                  {row.alias ? (
                    <span className="ml-1.5 text-xs text-muted-foreground">{row.alias}</span>
                  ) : null}
                </span>
                {row.kind !== "Name" ? (
                  <span
                    className={
                      rows[i - 1]?.kind === row.kind
                        ? "sr-only"
                        : "ml-auto shrink-0 text-xs font-normal text-muted-foreground"
                    }
                  >
                    {row.kind}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
