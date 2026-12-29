import { Toggle } from "~/components/ui/toggle";
import type { FeedLang } from "~/features/catalog/feed";

const LANG_OPTIONS: readonly { value: FeedLang; label: string; short: string }[] = [
  { value: "en", label: "English", short: "EN" },
  { value: "jp", label: "Japanese", short: "JP" },
  { value: "both", label: "Both languages", short: "EN + JP" },
];

export function LanguageSwitch({
  value,
  onChange,
  onGems,
}: {
  value: FeedLang | "gems";
  onGems?: () => void;
  onChange: (lang: FeedLang) => void;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Card language">
      {LANG_OPTIONS.map((o) => (
        <Toggle
          key={o.value}
          size="sm"
          aria-label={o.label}
          pressed={o.value === value}
          onPressedChange={() => onChange(o.value)}
          className={onGems ? "min-w-8 flex-1 px-1" : "min-w-10 flex-1"}
        >
          {o.short}
        </Toggle>
      ))}
      {onGems ? (
        <Toggle
          size="sm"
          className="px-2"
          aria-label="Chinese Gem Packs"
          pressed={value === "gems"}
          onPressedChange={onGems}
        >
          Gem Packs
        </Toggle>
      ) : null}
    </div>
  );
}
