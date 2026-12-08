import type { PLACEABLE_POWER_TYPES } from '@el-karta/plugin-power';

type PlaceableType = (typeof PLACEABLE_POWER_TYPES)[number];

/** The type picker's groups, in order; a device's type can only change within its group. */
export const POWER_PICKER_GROUPS = [
  { id: 'outlets', types: ['outlet', 'outlet_3phase'] },
  { id: 'lighting', types: ['ceiling_light', 'wall_light', 'emergency_light'] },
  { id: 'switches', types: ['switch'] },
  { id: 'panels', types: ['main_panel', 'sub_panel'] },
  { id: 'other', types: ['junction_box', 'fixed_equipment'] },
] as const satisfies readonly { id: string; types: readonly PlaceableType[] }[];

export const pickerGroupOf = (type: string) =>
  POWER_PICKER_GROUPS.find((g) => (g.types as readonly string[]).includes(type));
