import { describe, expect, it } from 'vitest';
import { kwPlusAction, newWarStatus, splitOwnFirst } from '@/lib/kw-entry';

it('allows an ordinary clan member to open chat without their leader', () => {
  expect(kwPlusAction(false)).toBe('chat');
});

it('preserves the leader-only challenge acceptance action', () => {
  expect(kwPlusAction(true)).toBe('accept');
});

describe("open KW requests page order", () => {
  const wars = [{ id: "a", from_clan_id: "x" }, { id: "b", from_clan_id: "me" }, { id: "c", from_clan_id: "y" }];
  it("puts the caller's own clan request first and the rest below", () => {
    const { own, others } = splitOwnFirst(wars, "me");
    expect(own.map((w) => w.id)).toEqual(["b"]);
    expect(others.map((w) => w.id)).toEqual(["a", "c"]);
  });
  it("lists every request below when the player has no clan", () => {
    const { own, others } = splitOwnFirst(wars, null);
    expect(own).toEqual([]);
    expect(others.map((w) => w.id)).toEqual(["a", "c", "b"].sort());
  });
});

it("publishes a member's KW request at once, without waiting for the leader", () => {
  expect(newWarStatus(false)).toBe("open");
  expect(newWarStatus(true)).toBe("pending");
});
