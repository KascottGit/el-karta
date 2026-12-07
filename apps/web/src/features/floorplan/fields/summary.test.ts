import type { Opening } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { openingSummary } from '../openings/opening-summary';
import { pt, wall } from '../walls/test-fixtures';
import { wallSummary } from '../walls/wall-summary';
import { areaText, centimetresText, joinSummary, metresText, sizeText } from './summary';

const t = i18n.t;

describe('summary formatting', () => {
  it('joins the known parts with a middle dot', () => {
    expect(joinSummary(['a', null, undefined, false, '', 'b'])).toBe('a · b');
    expect(joinSummary([false])).toBe('');
  });

  it('writes lengths to the centimetre, thicknesses in centimetres, sizes and areas', () => {
    expect(metresText(t, 2.6)).toBe('2,60 m');
    expect(metresText(t, 2.604)).toBe('2,60 m');
    expect(centimetresText(t, 0.15)).toBe('15 cm');
    expect(centimetresText(t, 0.125)).toBe('12,5 cm');
    expect(sizeText(t, 0.9, 2.1)).toBe('0,90 × 2,10 m');
    expect(areaText(t, 12.46)).toBe('12,5 m²');
  });
});

describe('wallSummary', () => {
  const a = { ...wall(pt(0, 0), pt(2.6, 0), 0.15), height: 2.4 };
  const b = wall(pt(0, 0), pt(0, 3), 0.15);

  it('gives a single wall its length, thickness and height', () => {
    expect(wallSummary(t, [a], 2.7)).toBe('2,60 m · 15 cm · 2,40 m hög');
  });

  it('falls back to the floor height for a wall without its own', () => {
    expect(wallSummary(t, [b], 2.7)).toBe('3,00 m · 15 cm · 2,70 m hög');
  });

  it('gives several walls only the values they share', () => {
    expect(wallSummary(t, [a, b], 2.7)).toBe('15 cm');
    expect(wallSummary(t, [a, { ...b, height: 2.4 }], 2.7)).toBe('15 cm · 2,40 m hög');
    expect(wallSummary(t, [a, { ...b, thickness: 0.3 }], 2.4)).toBe('2,40 m hög');
  });
});

describe('openingSummary', () => {
  const window: Opening = {
    id: 'w',
    wallId: 'wall',
    kind: 'window',
    offset: 1,
    width: 1.2,
    height: 1.3,
    sill: 0.9,
    provenance: { status: 'manual' },
  };
  const door: Opening = {
    id: 'd',
    wallId: 'wall',
    kind: 'door',
    offset: 3,
    width: 0.9,
    height: 2.1,
    provenance: { status: 'manual' },
  };

  it('gives the size and, for windows, the sill height', () => {
    expect(openingSummary(t, [window])).toBe('1,20 × 1,30 m · bröstning 0,90 m');
    expect(openingSummary(t, [door])).toBe('0,90 × 2,10 m');
  });

  it('leaves out what the openings do not share', () => {
    expect(openingSummary(t, [window, door])).toBe('');
    expect(openingSummary(t, [window, { ...window, id: 'w2', sill: 1 }])).toBe('1,20 × 1,30 m');
  });
});
