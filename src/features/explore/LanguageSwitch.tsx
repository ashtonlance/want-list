import { Toggle } from "~/components/ui/toggle";
import type { FeedLang } from "~/features/catalog/feed";

const LANG_OPTIONS: readonly { value: FeedLang; label: string; short: string }[] = [
  { value: "en", label: "English", short: "EN" },
  { value: "jp", label: "Japanese", short: "JP" },
  { value: "both", label: "Both languages", short: "Both" },
];

export function LanguageSwitch({ value, onChange }: { value: FeedLang; onChange: (lang: FeedLang) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Card language">
      {LANG_OPTIONS.map((o) => (
        <Toggle
          key={o.value}
          size="sm"
          aria-label={o.label}
          pressed={o.value === value}
          onPressedChange={() => onChange(o.value)}
          className="min-w-10 flex-1"
        >
          {o.short}
        </Toggle>
      ))}
    </div>
  );
}
