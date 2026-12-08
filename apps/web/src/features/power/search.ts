import type { Model } from '@el-karta/core';
import { PowerProps } from '@el-karta/plugin-power';
import { findDevice } from '@el-karta/core';
import { deviceTypeName } from '@/features/devices/type-name';
import { joinSummary } from '@/features/floorplan/fields/summary';
import type { SearchEntry, SearchProvider } from '@/features/search/search-provider';
import { breakerLine } from './breaker-label';

/**
 * Breakers by designation and circuit label ("Kök uttag"). Panels are devices on the plan and are
 * found by the core device provider.
 */
export const breakerSearch: SearchProvider = {
  id: 'breakers',
  groupKey: 'search.groups.breakers',
  order: 20,
  entries: (model: Model, t) => {
    const entries: SearchEntry[] = [];
    for (const floor of Object.values(model.floors)) {
      for (const breaker of Object.values(floor.data.devices)) {
        if (breaker.type !== 'breaker' || breaker.placement.kind !== 'container') continue;
        const parsed = PowerProps.breaker.safeParse(breaker.props);
        const circuit = parsed.success ? parsed.data.circuit : undefined;
        const panel = findDevice(model, breaker.placement.parentId)?.device;
        entries.push({
          key: breaker.id,
          text: joinSummary([breaker.label, circuit, panel?.label]),
          title: breaker.label || deviceTypeName(breaker),
          detail: joinSummary([breakerLine(breaker, t), panel?.label, floor.name]),
          target: { kind: 'device', deviceId: breaker.id },
        });
      }
    }
    return entries;
  },
};
