import { ArrowUpRightIcon } from "lucide-react";
import { quickShopLinks } from "~/features/cards/links";

/** The Shop section of a pick or live card's sheet. */
export function ShopLinks(card: {
  name: string;
  set: string;
  number: string;
  pid: number | null;
  jp: boolean;
}) {
  return (
    <div className="sec">
      <h4 className="sec-title">Shop</h4>
      <div className="shop">
        {quickShopLinks(card).map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noopener" title={l.title}>
            {l.label}
            {l.title ? <small>{l.title}</small> : null}
            <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0" />
          </a>
        ))}
      </div>
    </div>
  );
}
