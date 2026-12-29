import { Link, useLocation } from "@tanstack/react-router";
import { useMemo } from "react";
import { pidOf } from "~/features/cards/pricing";
import type { Card } from "~/features/cards/types";
import { artistOf, useCatalog } from "~/features/catalog/catalog";
import { matchCatalog } from "~/features/catalog/match";
import { sameName } from "~/features/catalog/names";

declare module "@tanstack/react-router" {
  interface HistoryState {
    fromArtistCredit?: boolean;
  }
}

/** Resolve saved cards against the catalog without writing artist metadata into the list. */
export function ArtistCredit({ name, pid, card }: { name?: string; pid?: number | null; card?: Card }) {
  const { data: cat } = useCatalog(!name && !!(pid ?? card));
  const location = useLocation();
  const artist = useMemo(() => {
    if (name) return name;
    if (!cat) return "";
    let product = card ? pidOf(card) : pid;
    if (!product && card?.set && card.number) {
      const match = matchCatalog(cat, card);
      if ("pid" in match) product = match.pid;
    }
    const row = product && cat.byPid.get(product);
    return row ? artistOf(cat, row) : "";
  }, [cat, name, card, pid]);
  if (!artist) return null;
  const here = location.pathname === "/explore" && sameName(location.search.artist ?? "", artist);
  return (
    <span>
      {here ? (
        <>Art by {artist}</>
      ) : (
        <Link
          className="flex w-fit max-w-full min-h-11 items-center font-semibold text-foreground underline underline-offset-2 [overflow-wrap:anywhere]"
          to="/explore"
          search={{ artist }}
          state={{ fromArtistCredit: true }}
        >
          Art by {artist}
        </Link>
      )}
    </span>
  );
}
