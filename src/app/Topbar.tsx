import { Link, useLocation } from "@tanstack/react-router";
import { ArrowUpIcon } from "lucide-react";
import { packs, volume } from "~/features/explore/gems/packs";
import { useEffect, useState } from "react";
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

function useScrollPosition() {
  const [position, setPosition] = useState<"top" | "scrolled" | "grid">("top");
  useEffect(() => {
    const onScroll = () =>
      setPosition(window.scrollY > 150 ? "grid" : window.scrollY > 4 ? "scrolled" : "top");
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return position;
}

export function Topbar() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const trading = pathname === "/trade-night";
  const section = sectionOf(pathname);
  const coll = useActiveCollection();
  const { email, canWrite } = useAuth();
  const { open } = useOverlayNav();
  const position = useScrollPosition();
  const gems = useLocation({ select: (l) => l.search.gems });
  const artist = useLocation({ select: (l) => l.search.artist });
  const pack = packs.find((p) => p.code === gems);
  const share = useShareLink();
  // A saved collection name is only trusted once collections load, so a renamed one isn't shared.
  const collsLoaded = useCollections().loaded;
  const title = trading ? "Trade Night" : section === "list" ? (coll ?? "My list") : TITLES[section];

  return (
    <header className={"topbar" + (position !== "top" ? " scrolled" : "")}>
      <div className="topbar-in">
        {section === "explore" ? (
          <div className="tb-title">
            <h1 className="sr-only">{title}</h1>
            <ExploreTabs />
          </div>
        ) : (
          <div className="tb-title">
            <h1 title={title}>{title}</h1>
          </div>
        )}
        <div className="tb-acts">
          {position === "grid" && pathname === "/explore" && !artist ? (
            <Button
              className="min-w-11 gap-1 px-2 lg:hidden"
              size="sm"
              variant="secondary"
              aria-label={
                gems
                  ? `Back to language and volumes, ${pack ? "volume " + volume(pack.code) : "all volumes"}`
                  : "Back to language and sets"
              }
              onClick={() => {
                window.scrollTo({ top: 0 });
                const selected = document.querySelector<HTMLElement>(
                  '.ex-tools .colltabs [aria-pressed="true"]',
                );
                selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
                selected?.focus({ preventScroll: true });
              }}
            >
              {pack ? `Vol. ${volume(pack.code)}` : gems ? "CN" : null}
              <ArrowUpIcon />
            </Button>
          ) : null}
          {trading ? (
            <Button asChild size="sm" variant="ghost">
              <Link to="/">My list</Link>
            </Button>
          ) : section === "list" ? (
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
