import {
  applyEdit,
  evenGrid,
  generateProject,
  setGrid,
  type Device,
  type FloorRecord,
  type Model,
} from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { breakerSearch } from '@/features/power/search';
import { fastest } from '@/features/view3d/fastest';
import { cellBounds, devicesInCell, gridCells } from './cells';
import { cellSearch, deviceSearch, roomSearch, zoneSearch } from './core-providers';
import { matchesTokens, tokenize } from './match';
import {
  buildSearchIndex,
  GROUP_LIMIT,
  runSearch,
  searchIndexFor,
  type SearchGroup,
} from './search-index';

const t = i18n.t.bind(i18n);
const providers = [deviceSearch, breakerSearch, roomSearch, zoneSearch, cellSearch];

const withGrid = (model: Model): { model: Model; floor: FloorRecord } => {
  const floor = Object.values(model.floors).sort((a, b) => a.sortOrder - b.sortOrder)[0]!;
  const grid = evenGrid({
    origin: { x: 0, y: 0 },
    x: { count: 6, spacing: 3 },
    y: { count: 6, spacing: 3 },
  });
  const next = applyEdit(model, setGrid(floor.id, grid)).model;
  return { model: next, floor: next.floors[floor.id]! };
};

const search = (model: Model, query: string): SearchGroup[] =>
  runSearch(buildSearchIndex(providers, model, t), model, query, t);
const group = (groups: SearchGroup[], id: string) => groups.find((g) => g.provider.id === id);

describe('matching', () => {
  it('splits into lower-cased words and keeps å ä ö as letters', () => {
    expect(tokenize('Kök-uttag, Ö2 ÅÄ')).toEqual(['kök', 'uttag', 'ö2', 'åä']);
  });

  it('needs every query token to prefix-match an entry token', () => {
    const tokens = tokenize('Kök uttag Plan 1');
    expect(matchesTokens(tokens, tokenize('kö'))).toBe(true);
    expect(matchesTokens(tokens, tokenize('uttag kök'))).toBe(true);
    expect(matchesTokens(tokens, tokenize('ök'))).toBe(false);
    expect(matchesTokens(tokens, tokenize('kök vägg'))).toBe(false);
    expect(matchesTokens(tokens, tokenize(''))).toBe(false);
  });

  it('does not fold diacritics', () => {
    expect(matchesTokens(tokenize('Våning'), tokenize('van'))).toBe(false);
    expect(matchesTokens(tokenize('Våning'), tokenize('vå'))).toBe(true);
  });
});

describe('providers', () => {
  const model = generateProject('medium');
  const floors = Object.values(model.floors);
  const devices = floors.flatMap((f) => Object.values(f.data.devices));

  it('finds devices by label, type name and room, but not breakers in a panel', () => {
    const outlet = devices.find((d) => d.type === 'outlet')!;
    const hits = group(search(model, 'uttag'), 'devices')!;
    expect(
      hits.entries.some((e) => e.target.kind === 'device' && e.target.deviceId === outlet.id),
    ).toBe(true);
    const breaker = devices.find((d) => d.type === 'breaker')!;
    expect(
      deviceSearch.entries!(model, t).some(
        (e) => e.target.kind === 'device' && e.target.deviceId === breaker.id,
      ),
    ).toBe(false);
  });

  it('finds breakers by designation and circuit label, with the panel and floor', () => {
    const breaker = devices.find(
      (d) => d.type === 'breaker' && typeof d.props.circuit === 'string' && d.props.circuit !== '',
    )!;
    const circuit = String(breaker.props.circuit);
    const byCircuit = group(search(model, circuit), 'breakers')!;
    const entry = byCircuit.entries.find(
      (e) => e.target.kind === 'device' && e.target.deviceId === breaker.id,
    )!;
    expect(entry.detail).toContain(circuit);
    const byLabel = group(search(model, breaker.label), 'breakers')!;
    expect(byLabel.entries.some((e) => e.key === breaker.id)).toBe(true);
  });

  it('finds rooms and zones on their floor', () => {
    const floor = floors.find((f) => Object.keys(f.data.rooms).length > 0)!;
    const room = Object.values(floor.data.rooms)[0]!;
    const hit = group(search(model, room.name), 'rooms')!.entries.find((e) => e.key === room.id)!;
    expect(hit.detail).toBe(floor.name);
    expect(hit.target).toEqual({
      kind: 'item',
      floorId: floor.id,
      item: { collection: 'rooms', id: room.id },
    });
    const zones = zoneSearch.entries!(model, t);
    expect(zones.every((z) => z.target.kind === 'item')).toBe(true);
  });

  it('gives nothing for an empty query', () => {
    expect(search(model, '   ')).toEqual([]);
  });

  it('shows at most 50 per group and still counts them all', () => {
    const groups = search(generateProject('large'), 'uttag');
    const many = groups.find((g) => g.total > GROUP_LIMIT);
    expect(many).toBeDefined();
    expect(many!.entries).toHaveLength(GROUP_LIMIT);
  });
});

describe('grid cells', () => {
  const base = generateProject('medium');
  const { model, floor } = withGrid(base);

  it('names every crossing', () => {
    const cells = gridCells(floor.data.grid!);
    expect(cells).toHaveLength(36);
    expect(cells.find((c) => c.name === 'C4')).toEqual({ name: 'C4', x: 'C', y: '4' });
    expect(gridCells({ xLines: [{ label: 'A', pos: 1 }], yLines: [] })).toEqual([
      { name: 'A', x: 'A', y: '' },
    ]);
  });

  it('lists the cell only on floors that have a grid, whatever the case', () => {
    const lower = group(search(model, 'b2'), 'cells')!;
    const cells = lower.entries.filter((e) => e.target.kind === 'cell');
    expect(cells).toHaveLength(1);
    expect(cells[0]).toMatchObject({
      title: 'B2',
      target: { kind: 'cell', floorId: floor.id, x: 'B', y: '2' },
    });
    expect(group(search(base, 'B2'), 'cells')).toBeUndefined();
    expect(group(search(model, 'B 2'), 'cells')).toBeDefined();
    expect(group(search(model, 'Z9'), 'cells')).toBeUndefined();
  });

  it('lists the devices in the cell after it, and they match the cell the grid names', () => {
    const grid = floor.data.grid!;
    const cell = gridCells(grid).find((c) => devicesInCell(floor.data, grid, c.name).length > 0)!;
    const inCell = devicesInCell(floor.data, grid, cell.name);
    const hits = group(search(model, cell.name), 'cells')!.entries;
    const deviceHits = hits.filter((e) => e.target.kind === 'device');
    expect(deviceHits.map((e) => e.target.kind === 'device' && e.target.deviceId).sort()).toEqual(
      [...inCell].sort(),
    );
    expect(hits[0]!.detail).toContain(floor.name);
    expect(
      inCell.every((id) => (floor.data.devices[id] as Device).placement.kind !== 'container'),
    ).toBe(true);
  });

  it('bounds a cell by half a grid step around the crossing, and a missing axis by the floor', () => {
    expect(cellBounds(floor.data, 'B', '2')).toEqual({
      minX: 1.5,
      maxX: 4.5,
      minY: 1.5,
      maxY: 4.5,
    });
    const xOnly = { ...floor.data, grid: { xLines: floor.data.grid!.xLines, yLines: [] } };
    const rect = cellBounds(xOnly, 'B', '')!;
    expect(rect.maxX - rect.minX).toBe(3);
    expect(rect.maxY - rect.minY).toBeGreaterThan(3);
    expect(cellBounds(floor.data, 'Q', '9')).not.toBeNull();
    expect(cellBounds({ ...floor.data, grid: undefined }, 'B', '2')).toBeNull();
  });
});

describe('search performance on the large project', () => {
  const model = generateProject('large');

  // Measured here: index about 70 ms, a query under 1 ms.
  it('builds the index within 100 ms and answers a query within 10 ms', () => {
    const build = fastest(
      3,
      () => undefined,
      () => buildSearchIndex(providers, model, t),
    );
    const index = buildSearchIndex(providers, model, t);
    const query = fastest(
      5,
      () => undefined,
      () => runSearch(index, model, 'uttag kök', t),
    );
    expect(build).toBeLessThan(100);
    expect(query).toBeLessThan(10);
  });

  it('keeps the index per model', () => {
    const a = searchIndexFor(providers, model, t);
    expect(searchIndexFor(providers, model, t)).toBe(a);
    const other = withGrid(model).model;
    expect(searchIndexFor(providers, other, t)).not.toBe(a);
  });
});
