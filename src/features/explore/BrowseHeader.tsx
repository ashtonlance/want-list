import { useNavigate } from "@tanstack/react-router";
import { ChevronDownIcon, CircleUserRoundIcon, SparklesIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useOverlayNav } from "~/app/overlayNav";
import { Button } from "~/components/ui/button";
import { useAuth } from "~/features/auth/AuthProvider";
import type { FeedLang } from "~/features/catalog/feed";
import { tabSearch } from "./state";

type Language = FeedLang | "gems";

interface Props {
  children: ReactNode;
  lang: Language;
  onLanguage: (lang: FeedLang) => void;
  onGems: () => void;
  scope: string;
  onScope: () => void;
}

/** One sticky header for the phone. The field owns its dropdown and the
 * picker keeps the selected scope visible even far down the virtual grid. */
export function BrowseHeader({ children, lang, onLanguage, onGems, scope, onScope }: Props) {
  const { email } = useAuth();
  const { open } = useOverlayNav();
  const navigate = useNavigate();
  return (
    <header className="topbar browse-header">
      <h1 className="sr-only">Explore</h1>
      <div className="flex items-center gap-1.5 [&>button]:size-[44px] [&>button_svg]:max-h-[26px] [&>button_svg]:max-w-[26px]">
        {children}
        <Button
          size="icon-lg"
          variant={email ? "default" : "ghost"}
          aria-label="Account and sign in"
          onClick={() => open({ panel: "account" })}
        >
          {email ? email.charAt(0).toUpperCase() : <CircleUserRoundIcon className="size-5" />}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <div className="flex items-center rounded-lg bg-secondary" role="group" aria-label="Card language">
          {(["en", "jp", "gems"] as const).map((value) => {
            const selected = lang === value || (lang === "both" && value !== "gems");
            const label = value === "en" ? "English" : value === "jp" ? "Japanese" : "Chinese Gem Packs";
            return (
              <Button
                key={value}
                variant={selected ? "default" : "ghost"}
                size="sm"
                className="w-[44px] px-0 text-[13px]"
                aria-label={label}
                title={label}
                aria-pressed={selected}
                onClick={() => (value === "gems" ? onGems() : onLanguage(value))}
              >
                {value === "gems" ? "CN" : value.toUpperCase()}
              </Button>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="min-w-[70px] flex-1 justify-start gap-0.5 px-1 text-[13px] max-[360px]:px-0.5"
          title={scope}
          aria-haspopup="dialog"
          aria-label={lang === "gems" ? `Gem Pack volumes, ${scope}` : `Choose set, ${scope}`}
          onClick={onScope}
        >
          <span className="line-clamp-2 text-left leading-tight whitespace-normal [overflow-wrap:anywhere]">
            {lang === "both" ? "EN + JP · " + scope : scope}
          </span>
          <ChevronDownIcon className="size-3.5 text-muted-foreground" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1 px-1"
          onClick={() => void navigate({ to: "/explore/picks", search: tabSearch.get().picks })}
        >
          <SparklesIcon className="size-4 max-[360px]:hidden" /> For you
        </Button>
      </div>
    </header>
  );
}
