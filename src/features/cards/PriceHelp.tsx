export function PriceHelp() {
  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer py-3 font-semibold">How prices work</summary>
      <footer className="about">
        <p>
          Check price looks up the card now. Market is the dated TCGplayer price before shipping. A listing is
          an asking price. Only shipped deals include shipping. DoubleHolo opens the set unless the card has a
          saved link.
        </p>
        <p>
          Gem Packs use Cardmarket’s 30-day average and lowest ask in euros. USD estimates use the dated ECB
          rate shown, sometimes the last saved rate. They stay outside USD totals.
        </p>
        <p>
          A manual value on your copy overrides its market value. Gains include only copies with both cost and
          value.
        </p>
      </footer>
    </details>
  );
}
