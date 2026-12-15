import { expect, it } from 'vitest';
import { GARMENTS, OUTFIT_CELLS, asOutfitResult, cellIndex, hopPath, nextSpin, outfitKey, pickOutfit, validOutfitChances } from '@/lib/outfit-spin';

it('the 999 cell is shown on the board but no roll and no result can land on it', () => {
  expect(OUTFIT_CELLS.some((cell) => cell.id === 'd999')).toBe(true);
  for (let roll = 0; roll < 100; roll += 0.01) expect(['d572', 'd110', 'clothes', 'coins']).toContain(pickOutfit(roll, { clothes: 20, d110: 0.3, d572: 0.02 }));
  expect(cellIndex('d999')).toBe(-1);
  expect(asOutfitResult({ outcome: 'd999', diamonds: 999, coins: 0, balance: 999 })).toBeNull();
});

it('the board holds 572, 110, every garment separately and the coin prizes', () => {
  const ids = OUTFIT_CELLS.map((cell) => cell.id);
  expect(ids).toHaveLength(14);
  expect(new Set(ids).size).toBe(14);
  for (const id of ['d572', 'd110a', 'd110b', ...GARMENTS, 'c5', 'c10', 'c15', 'c20', 'c30', 'c50']) expect(ids).toContain(id);
});

it('first spin is free, the second costs 10, the third 100, then nothing', () => {
  const costs: [number, number] = [10, 100];
  expect(nextSpin({ freeDone: false, paid: 0, costs })).toEqual({ cost: 0 });
  expect(nextSpin({ freeDone: true, paid: 0, costs })).toEqual({ cost: 10 });
  expect(nextSpin({ freeDone: true, paid: 1, costs })).toEqual({ cost: 100 });
  expect(nextSpin({ freeDone: true, paid: 2, costs })).toBeNull();
});

it('the light always stops on the cell the database chose', () => {
  for (let start = 0; start < 14; start++) for (let target = 0; target < 14; target++) {
    const path = hopPath(start, target);
    expect(path.at(-1)).toBe(target);
    expect(path.length).toBeGreaterThanOrEqual(14);
  }
  expect(OUTFIT_CELLS[cellIndex('d110', 1)]?.id).toBe('d110b');
});

it('each combination of garments has its own flame picture', () => {
  expect(outfitKey([])).toBe('');
  expect(outfitKey(['slippers', 'hat'])).toBe('hp');
  expect(outfitKey(['gloves', 'scarf', 'slippers', 'hat'])).toBe('hsgp');
});

it('chances never exceed 100 percent together', () => {
  expect(validOutfitChances({ clothes: 20, d110: 0.3, d572: 0.02 })).toBe(true);
  expect(validOutfitChances({ clothes: 99, d110: 1, d572: 1 })).toBe(false);
  expect(validOutfitChances({ clothes: -1, d110: 0, d572: 0 })).toBe(false);
});
