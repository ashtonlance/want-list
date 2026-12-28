import type { Lang } from "~/features/cards/types";
import { cn } from "~/lib/utils";

interface Identity {
  set?: string;
  number?: string;
  language?: Lang;
  printing?: string;
}

/** Exact identity before the potentially long set title, so collector numbers stay visible. */
export function CardTileIdentity({ set, number, language, printing }: Identity) {
  const key = [number ? `#${number}` : "", language].filter(Boolean).join(" · ");
  return (
    <>
      {key || set ? (
        <div className="card-caption-id">
          {key ? <span className="card-caption-number">{key}</span> : null}
          {set ? (
            <span className="card-caption-set" title={set}>
              {set}
            </span>
          ) : null}
        </div>
      ) : null}
      {printing ? (
        <div className="card-caption-print" title={printing}>
          {printing}
        </div>
      ) : null}
    </>
  );
}

export function CardTilePrice({
  amount,
  label,
  deal,
}: {
  amount: string | null;
  label: string;
  deal?: boolean;
}) {
  return (
    <span className="card-caption-price">
      {amount ? <span className={cn("ex-price", deal && "deal")}>{amount}</span> : null}
      <small>{label}</small>
    </span>
  );
}
