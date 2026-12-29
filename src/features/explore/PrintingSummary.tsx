/** Keep the exact printing visible while the card scrolls behind the save dock. */
export function PrintingSummary({
  set,
  number,
  lang,
  variant,
}: {
  set: string;
  number: string;
  lang: string;
  variant?: string;
}) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs [overflow-wrap:anywhere]">
      <span className="font-semibold">
        {lang} #{number}
      </span>
      <span>{set}</span>
      {variant ? <span className="text-muted-foreground">{variant}</span> : null}
    </p>
  );
}
