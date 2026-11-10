import { beforeEach, expect, it } from "vitest";
import { readRecentPlayerIds, recentPlayerIds, rememberPlayerId, saveRecentPlayerIds } from "@/lib/recent-player-search";

beforeEach(() => localStorage.clear());

it("remembers submitted IDs newest first without duplicates", () => {
  expect(rememberPlayerId(["12345678", "87654321"], " 87654321 ")).toEqual(["87654321", "12345678"]);
});
it("does not record nickname searches as IDs", () => {
  expect(rememberPlayerId(["12345678"], "Eugen")).toEqual(["12345678"]);
});
it("persists recent IDs only for the account that searched them", () => {
  saveRecentPlayerIds("player-a", ["12345678"]);
  expect(readRecentPlayerIds("player-a")).toEqual(["12345678"]);
  expect(readRecentPlayerIds("player-b")).toEqual([]);
  saveRecentPlayerIds("player-a", []);
  expect(readRecentPlayerIds("player-a")).toEqual([]);
});
it("rejects malformed stored entries", () => {
  expect(recentPlayerIds([null, "Eugen", "12345678", "12345678", 123])).toEqual(["12345678"]);
});