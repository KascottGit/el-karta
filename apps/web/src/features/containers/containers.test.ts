import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Device } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { firstEmptySlot, slotRows } from './slots';

const child = (id: string, slot: number): Device => ({
  id,
  domain: 'x',
  type: 'y',
  label: id,
  placement: { kind: 'container', parentId: 'p', slot },
  props: {},
  ports: [],
  provenance: { status: 'manual' },
});

describe('slotRows', () => {
  it('lists every position in order with what sits in it', () => {
    const rows = slotRows(4, [child('b', 2), child('a', 0)]);
    expect(rows.map((r) => [r.slot, r.items.map((d) => d.id)])).toEqual([
      [0, ['a']],
      [1, []],
      [2, ['b']],
      [3, []],
    ]);
  });

  it('keeps children past the count and a doubly taken position', () => {
    const rows = slotRows(2, [child('a', 5), child('b', 1), child('c', 1)]);
    expect(rows.map((r) => [r.slot, r.items.length])).toEqual([
      [0, 0],
      [1, 2],
      [5, 1],
    ]);
  });

  it('ignores devices that are not in a slot', () => {
    const loose: Device = { ...child('l', 0), placement: { kind: 'floor', at: { x: 0, y: 0 } } };
    expect(slotRows(1, [loose])[0]?.items).toEqual([]);
  });
});

describe('firstEmptySlot', () => {
  it('is the lowest free position, and undefined when full', () => {
    expect(firstEmptySlot(slotRows(3, [child('a', 0), child('b', 2)]), 3)).toBe(1);
    expect(firstEmptySlot(slotRows(2, [child('a', 0), child('b', 1)]), 2)).toBeUndefined();
  });

  it('does not count positions past the count as free', () => {
    expect(firstEmptySlot(slotRows(1, [child('a', 0), child('b', 3)]), 1)).toBeUndefined();
  });
});

describe('boundary', () => {
  it('imports nothing power-specific', () => {
    const dir = import.meta.dirname;
    const sources = readdirSync(dir).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts'),
    );
    expect(sources.length).toBeGreaterThan(0);
    for (const file of sources) {
      const imports = readFileSync(join(dir, file), 'utf8').match(/from '[^']+'/g) ?? [];
      for (const spec of imports) expect(spec, file).not.toMatch(/plugin-|power/);
    }
  });
});
