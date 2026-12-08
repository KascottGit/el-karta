import type { Device } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { breakerLine } from './breaker-label';

const breaker = (props: Device['props']): Device => ({
  id: 'b',
  domain: 'power',
  type: 'breaker',
  label: 'C-F3',
  placement: { kind: 'container', parentId: 'p', slot: 2 },
  props,
  ports: [],
  provenance: { status: 'manual' },
});

describe('breakerLine', () => {
  it('lists what is known, in order', () => {
    const b = breaker({ rating: 16, poles: 1, phase: 'L2', circuit: 'Kök uttag' });
    expect(breakerLine(b, i18n.t, 5)).toBe('F3 · 16 A · L2 · Kök uttag · 5 enheter');
    expect(breakerLine(breaker({}), i18n.t)).toBe('F3');
  });

  it('shows the poles instead of a phase for a 3-pole breaker', () => {
    const b = breaker({ rating: 25, poles: 3, phase: 'L1' });
    expect(breakerLine(b, i18n.t, 1)).toBe('F3 · 25 A · 3-polig · 1 enhet');
  });
});
