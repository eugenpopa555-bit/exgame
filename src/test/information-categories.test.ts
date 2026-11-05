import { expect, it } from "vitest";
import { entriesInCategory } from "../lib/information-categories";

it("keeps entries in their administrator-selected category", () => {
  const entries = [{ name: "A", category_id: "streamers" }, { name: "B", category_id: "partners" }];
  expect(entriesInCategory(entries, "streamers")).toEqual([entries[0]]);
  expect(entriesInCategory(entries, "partners")).toEqual([entries[1]]);
});

it("preserves uncategorized entries separately from named categories", () => {
  const entries = [{ name: "Existing", category_id: null }, { name: "New", category_id: "category" }];
  expect(entriesInCategory(entries, null)).toEqual([entries[0]]);
});