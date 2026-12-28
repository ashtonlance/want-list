import assert from "node:assert/strict";
import {test} from "node:test";
import { refresh } from "./gem-prices.mjs";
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
