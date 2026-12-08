import { generateProject, indexModel } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { fastest } from '@/features/view3d/fastest';
import { connectRings, refusalFor } from './connect-tool';
import { sourceGroups } from './source-options';

describe('connect performance', () => {
  // Measured at about 9 ms for the picker's list and 20 taps' rings and checks (745 breakers).
  it('lists the source picker’s breakers and rings a breaker’s members on the large project', () => {
    const model = generateProject('large');
    indexModel(model);
    const devices = Object.values(model.floors).flatMap((f) => Object.values(f.data.devices));
    const subPanel = devices.find((d) => d.type === 'sub_panel')!;
    const breakers = devices.filter((d) => d.type === 'breaker');
    const floor = Object.values(model.floors)[0]!.data;
    let offered = 0;
    const elapsed = fastest(
      3,
      () => null,
      () => {
        offered = sourceGroups(model, [subPanel.id]).reduce((n, g) => n + g.breakers.length, 0);
        for (const breaker of breakers.slice(0, 20)) {
          connectRings(model, floor, { id: breaker.id, kind: 'circuit' });
          refusalFor(model, { id: breaker.id, kind: 'circuit' }, subPanel);
        }
      },
    );
    expect(offered).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(50);
  });
});
