import type { ContainerTypeDef, Device, LabelTemplate } from '@el-karta/core';
import { PANEL_TYPES, PowerProps } from './types.ts';

/** A panel of unknown size shows at least this many positions. */
export const MIN_UNKNOWN_SLOTS = 12;

/** `props.slots` when known; otherwise up to the highest used position, and at least 12. */
export function panelSlotCount(panel: Device, children: readonly Device[]): number {
  const props = PowerProps.main_panel.safeParse(panel.props);
  const slots = props.success ? props.data.slots : undefined;
  if (slots !== undefined) return slots;
  let used = 0;
  for (const child of children) {
    if (child.placement.kind === 'container') used = Math.max(used, child.placement.slot + 1);
  }
  return Math.max(used, MIN_UNKNOWN_SLOTS);
}

export const panelContainers: readonly ContainerTypeDef[] = PANEL_TYPES.map((deviceType) => ({
  deviceType,
  accepts: ['breaker'],
  slotCount: panelSlotCount,
}));

/** A breaker is named after its panel and position: `C-F3`. */
export const breakerLabelTemplate: LabelTemplate = {
  id: 'breaker',
  labelKey: 'power.labelTemplates.breaker',
  pattern: '{parent}-F{n}',
  deviceTypes: ['breaker'],
};
