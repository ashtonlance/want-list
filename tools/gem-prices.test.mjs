import assert from "node:assert/strict";
import {test} from "node:test";
import { refresh, exchangeRate } from "./gem-prices.mjs";
const snapshot = {asOf:"2025-01-01T00:00:00.000Z",items:{A:[33,"holo",3,2],B:[66,"standard",8,3]}};
const prices = [
  {idProduct:66,idCategory:51,avg30:10,low:0,"avg30-holo":99,"low-holo":5},
  {idProduct:33,idCategory:51,avg30:99,low:3,"avg30-holo":null,"low-holo":0.25},
];
const guide = {version:1,createdAt:"2025-01-02T02:00:00+0100",priceGuides:prices};
test("selects only pinned product IDs and matching guide columns and preserves missing data",()=>{
  assert.deepEqual(refresh(snapshot,guide),{
    asOf:"2025-01-02T01:00:00.000Z",
    items:{A:[33,"holo",null,.25],B:[66,"standard",10,null]}
  });
});
test("rejects duplicate rows, partial downloads, old or malformed dates",()=>{
  for (const patch of [{priceGuides:[...prices,...prices]},{priceGuides:prices.slice(1)},{createdAt:"2024-01-01"},{createdAt:"?"}])
    assert.throws(()=>refresh(snapshot,{...guide,...patch}));
});

const xml = `<gesmes:Envelope><gesmes:name>European Central Bank</gesmes:name>
<Cube><Cube time='2025-01-03'><Cube currency='JPY' rate='165.33'/>
<Cube currency='USD' rate='1.0677'/></Cube></Cube></gesmes:Envelope>`;
const prior = { source: "ECB", date: "2025-01-02", usdPerEur: 1.05 };
const pinned = { ...prior, date: "2025-01-01", usdPerEur: 1.04 };

test("uses the dated USD observation and never regresses on stale or missing feeds", () => {
  assert.deepEqual(exchangeRate(xml, prior, pinned), {
    source: "ECB", date: "2025-01-03", usdPerEur: 1.0677, fallback: false,
  });
  for (const feed of ["", xml.replace("01-03", "01-01"), xml.replace("1.0677", "0"),
    xml.replace("USD", "CAD"), xml.repeat(2), xml.slice(0, -4), xml.replace("2025", "2999")]) {
    assert.deepEqual(exchangeRate(feed, prior, pinned), { ...prior, fallback: true });
  }
  assert.deepEqual(exchangeRate("", null, pinned), { ...pinned, fallback: true });
  assert.equal(exchangeRate("", { ...prior, source: "other" }, null), null);
});
