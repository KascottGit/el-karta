import { applyEdit, combine, updateDevice } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { ModelBuilder } from '../../../../../packages/core/test/builder';
import { alongRow, defaultPattern, nameDevices, orderDevices } from './naming';

const at = (id: string, x: number, y: number) => ({ id, at: { x, y } });

describe('alongRow', () => {
  it('reads a wide row left to right whatever the selection order', () => {
    expect(alongRow([at('c', 3, 0), at('a', 1, 0), at('b', 2, 0)])).toEqual(['a', 'b', 'c']);
  });

  it('reads a column top to bottom', () => {
    expect(alongRow([at('c', 0, 3), at('a', 0, 1), at('b', 0, 2)])).toEqual(['a', 'b', 'c']);
  });

  it('reads a grid wider than tall by column, then down', () => {
    const grid = [at('d', 2, 1), at('a', 0, 0), at('c', 2, 0), at('b', 0, 1), at('e', 4, 0)];
    expect(alongRow(grid)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('reads a grid taller than wide by row, then across', () => {
    const grid = [at('d', 1, 2), at('a', 0, 0), at('c', 0, 2), at('b', 1, 0), at('e', 0, 4)];
    expect(alongRow(grid)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('treats nearly equal positions as a tie and keeps the given order for equal ones', () => {
    expect(alongRow([at('b', 1.02, 1), at('a', 1, 2), at('c', 5, 0)])).toEqual(['b', 'a', 'c']);
    expect(alongRow([at('x', 1, 1), at('y', 1, 1), at('z', 4, 1)])).toEqual(['x', 'y', 'z']);
  });

  it('puts devices without a position last', () => {
    expect(alongRow([{ id: 'n', at: null }, at('b', 2, 0), at('a', 1, 0)])).toEqual([
      'a',
      'b',
      'n',
    ]);
  });
});

describe('defaultPattern', () => {
  it('is the shared prefix without its digits and {n}', () => {
    expect(defaultPattern(['UC2-F1', 'UC2-F2', 'UC2-F10'])).toBe('UC2-F{n}');
    expect(defaultPattern(['Lampa', 'Lampa'])).toBe('Lampa{n}');
  });

  it('is {n} when nothing is shared or nothing is named', () => {
    expect(defaultPattern(['A1', 'B1'])).toBe('{n}');
    expect(defaultPattern(['', ''])).toBe('{n}');
    expect(defaultPattern([])).toBe('{n}');
  });
});

describe('naming a floor', () => {
  function build() {
    const b = new ModelBuilder();
    const room = b.room(
      0,
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 4 },
        { x: 0, y: 4 },
      ],
      { name: 'Kök' },
    );
    const devices = [3, 1, 2].map((x) =>
      b.device(0, 'outlet', { kind: 'floor', at: { x, y: 1 } }, [], { roomId: room.id }),
    );
    const model = b.build();
    return { model, floor: Object.values(model.floors)[0]!, ids: devices.map((d) => d.id) };
  }

  it('orders by position or by selection and numbers with room and floor', () => {
    const { model, floor, ids } = build();
    const devices = ids.map((id) => floor.data.devices[id]!);
    const along = orderDevices(floor, devices, 'row');
    expect(along.map((d) => d.id)).toEqual([ids[1], ids[2], ids[0]]);
    expect(orderDevices(floor, devices, 'selection').map((d) => d.id)).toEqual(ids);
    const named = nameDevices(floor, along, '{room}-{floor}-{n:2}', { start: 5, step: 5 });
    expect(named.map((n) => n.label)).toEqual(['Kök-Plan 1-05', 'Kök-Plan 1-10', 'Kök-Plan 1-15']);
    const edit = combine(...named.map((n) => updateDevice(n.id, { label: n.label })));
    const next = applyEdit(model, edit).model;
    expect(next.floors[floor.id]!.data.devices[ids[1]!]!.label).toBe('Kök-Plan 1-05');
  });
});
