import { Outlet, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { exploreTabOf, sectionOf } from "~/app/sections";
import { validateLiveSearch, validatePicksSearch } from "./search";
import { tabSearch } from "./state";

/** Explore: Browse (every card, sets, search) and For you (picks), each tab keeping its own search. */
export function ExploreLayout() {
  const { pathname, search } = useLocation();
  const tab = exploreTabOf(pathname);

  useEffect(() => {
    // The outgoing layout can see the next section's URL before unmounting.
    if (sectionOf(pathname) !== "explore") return;
    // A gallery opened from another screen should leave the last Browse search intact.
    if (tab === "live" && search.artist) return;
    tabSearch.set((prev) =>
      tab === "picks"
        ? { ...prev, picks: validatePicksSearch(search) }
        : { ...prev, live: validateLiveSearch(search) },
    );
  }, [pathname, tab, search]);

  return <Outlet />;
}
