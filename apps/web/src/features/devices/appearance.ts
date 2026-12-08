import type { Device, IssueSeverity } from '@el-karta/core';
import type { CanvasColors } from '@/ui/theme/tokens';

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle';

/** A device colour token (`device.*` in `ui/theme/tokens.ts`), resolved per theme when drawn. */
export type DeviceTone = Exclude<keyof CanvasColors['device'], 'markerStroke'>;

/** What a device is drawn in: its own tone, or the worst severity of its issues. */
export type DeviceTint = DeviceTone | IssueSeverity;

export const tintColor = (c: CanvasColors, tint: DeviceTint): string =>
  tint === 'error' || tint === 'warning' || tint === 'info' ? c.issue[tint] : c.device[tint];

/** How a device is drawn in 2D and 3D until its domain brings its own icons. */
export interface DeviceAppearance {
  shape: MarkerShape;
  tone: DeviceTone;
}

const FALLBACK: DeviceAppearance = { shape: 'circle', tone: 'fallback' };

const byDomain: Readonly<Record<string, DeviceAppearance>> = {
  power: { shape: 'circle', tone: 'power' },
  furnishing: { shape: 'square', tone: 'furnishing' },
};

/** Keyed `domain:type`; overrides the domain's appearance. */
const byType: Readonly<Record<string, DeviceAppearance>> = {
  'power:main_panel': { shape: 'square', tone: 'mainPanel' },
  'power:sub_panel': { shape: 'square', tone: 'subPanel' },
  'power:outlet_3phase': { shape: 'circle', tone: 'outlet3phase' },
  'power:emergency_light': { shape: 'triangle', tone: 'emergencyLight' },
  'power:junction_box': { shape: 'square', tone: 'junctionBox' },
  'power:fixed_equipment': { shape: 'diamond', tone: 'equipment' },
  'power:outlet': { shape: 'circle', tone: 'outlet' },
  'power:switch': { shape: 'diamond', tone: 'switch' },
  'power:ceiling_light': { shape: 'triangle', tone: 'ceilingLight' },
  'power:wall_light': { shape: 'triangle', tone: 'wallLight' },
};

/**
 * The ring a domain's connect tool draws around the devices connected to its source; nothing is
 * drawn between them, since the route is unknown (principle 9).
 */
export const MEMBER_TONE = 'member' satisfies DeviceTone;

export function deviceAppearance(device: Pick<Device, 'domain' | 'type'>): DeviceAppearance {
  return byType[`${device.domain}:${device.type}`] ?? byDomain[device.domain] ?? FALLBACK;
}

/**
 * Devices inside a container (breakers in a panel) are shown by the container view, not as their
 * own marker on the plan or in 3D.
 */
export const hasOwnMarker = (device: Pick<Device, 'placement'>): boolean =>
  device.placement.kind !== 'container';
