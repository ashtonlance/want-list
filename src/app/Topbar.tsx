import { ChevronDownIcon } from "lucide-react";
import { Link, useLocation } from "@tanstack/react-router";
import { useDesktop } from "~/lib/useMediaQuery";
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/features/auth/AuthProvider";
import { ExploreTabs } from "~/features/explore/ExploreTabs";
import { useActiveCollection } from "~/features/list/useActiveCollection";
import { useCollections } from "~/features/cards/useCollections";
import { useShareLink } from "~/features/share/useShareLink";
import { PlusIcon, ShareIcon } from "~/ui/icons";
import { useOverlayNav } from "./overlayNav";
import { sectionOf } from "./sections";

const TITLES = { explore: "Explore", binders: "Binders" } as const;

function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return scrolled;
}

export function Topbar() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const trading = pathname === "/trade-night";
  const section = sectionOf(pathname);
  const coll = useActiveCollection();
  const { email, canWrite } = useAuth();
  const { open } = useOverlayNav();
  const scrolled = useScrolled();
  const desktop = useDesktop();
  const artist = useLocation({ select: (l) => l.search.artist });

  const share = useShareLink();
  // A saved collection name is only trusted once collections load, so a renamed one isn't shared.
  const collsLoaded = useCollections().loaded;
  const title = trading ? "Trade Night" : section === "list" ? (coll ?? "My list") : TITLES[section];

  // Mobile Browse renders its own search and navigation as one header.
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || desktop || typeof ResizeObserver === "undefined") return;
    const size = () =>
      document.documentElement.style.setProperty("--topbar-h", String(el.offsetHeight) + "px");
    const observer = new ResizeObserver(size);
    observer.observe(el);
    size();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--topbar-h");
    };
  }, [desktop, pathname, artist]);
  if (!desktop && (pathname === "/explore" || pathname === "/explore/") && !artist) return null;
  return (
    <header ref={bar} className={"topbar" + (scrolled ? " scrolled" : "")}>
      <div className="topbar-in">
        {section === "explore" ? (
          <div className="tb-title">
            <h1 className="sr-only">{title}</h1>
            <ExploreTabs />
          </div>
        ) : (
          <div className="tb-title">
            <h1 title={title}>
              {!desktop && coll && section === "list" && !trading ? (
                <button
                  className="flex w-full min-h-11 items-center gap-1 border-0 bg-transparent p-0 text-left"
                  aria-label={`Switch or manage collections, ${title}`}
                  onClick={() => open({ panel: "collections" })}
                >
                  <span className="truncate">{title}</span>
                  <ChevronDownIcon size={18} className="shrink-0" />
                </button>
              ) : (
                title
              )}
            </h1>
          </div>
        )}
        <div className="tb-acts">
          {trading ? (
            <Button asChild size="sm" variant="ghost">
              <Link to="/">My list</Link>
            </Button>
          ) : section === "list" && (desktop || !coll) ? (
            <Button asChild size="sm" variant="secondary">
              <Link to="/trade-night" aria-label="Trade Night">
                <span>
                  Trade<span className="max-[360px]:hidden"> Night</span>
                </span>
              </Link>
            </Button>
          ) : null}
          {section === "list" && !trading ? (
            <Button
              size="icon"
              aria-label={coll ? `Share ${coll}` : "Share the want list"}
              disabled={coll !== null && !collsLoaded}
              onClick={() => void share(coll)}
            >
              <ShareIcon />
            </Button>
          ) : null}
          {canWrite && section === "list" && !trading ? (
            <Button
              variant="default"
              size="icon"
              disabled={!collsLoaded}
              aria-label="Add a card"
              onClick={() => open({ panel: "add" })}
            >
              <PlusIcon />
            </Button>
          ) : null}
          <Button
            size={email ? "icon" : "sm"}
            variant={email ? "default" : "secondary"}
            aria-label="Account and sign in"
            onClick={() => open({ panel: "account" })}
          >
            {email ? email.charAt(0).toUpperCase() : "Sign in"}
          </Button>
        </div>
      </div>
    </header>
  );
}
