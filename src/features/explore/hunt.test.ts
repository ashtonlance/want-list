import { expect, it } from "vitest";
import { printings } from "./recs/illustrations";
import { forget, restore, remember, lastComparison, resume } from "./hunt";

it("groups the two Eevee illustrations without merging product IDs", () => {
  expect(printings("cat:264218")).toEqual(expect.arrayContaining(["cat:264218", "cat:571462"]));
});
it("resumes only the requested comparison and keeps private list IDs out of storage", () => {
  remember("cat:264218", "Eevee", "private", "cat:571462", 99);
  expect(restore("private")?.offset).toBe(99);
  expect(restore("another")).toBeUndefined();
  forget("private");
  const item = lastComparison();
  if (!item) throw Error();
  expect(JSON.stringify(item)).not.toContain("private");
  resume(item);
  expect(restore("cat:264218")?.result).toBe("cat:571462");
  forget(item.seed);
});
