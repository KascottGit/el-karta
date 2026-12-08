import { CONTAINS, type DeviceTypeDef, type PortDef } from '@el-karta/core';
import { z } from 'zod';

export const POWER_DOMAIN = 'power';

/** Every registered power type; `breaker` only ever sits in a panel's slot. */
export const POWER_TYPES = [
  'outlet',
  'outlet_3phase',
  'switch',
  'wall_light',
  'ceiling_light',
  'emergency_light',
  'junction_box',
  'fixed_equipment',
  'main_panel',
  'sub_panel',
  'breaker',
] as const;
export type PowerType = (typeof POWER_TYPES)[number];

/** The types photos can detect (M11). */
export const PHOTO_POWER_TYPES = ['outlet', 'switch', 'wall_light', 'ceiling_light'] as const;

export const PANEL_TYPES = ['main_panel', 'sub_panel'] as const;
export type PanelType = (typeof PANEL_TYPES)[number];
export const isPanelType = (type: string): type is PanelType =>
  (PANEL_TYPES as readonly string[]).includes(type);

/** Lights a switch controls; an emergency light runs on its own and needs no switch. */
export const SWITCHED_LIGHT_TYPES = ['wall_light', 'ceiling_light'] as const;

export const SWITCH_VARIANTS = ['single', 'double', 'dimmer'] as const;
export const BREAKER_RATINGS = [6, 10, 13, 16, 20, 25, 32, 35, 40, 50, 63] as const;
export const PHASES = ['L1', 'L2', 'L3'] as const;
export type Phase = (typeof PHASES)[number];
export const BREAKER_KINDS = ['MCB', 'RCD', 'RCBO'] as const;
export const EQUIPMENT_KINDS = ['machine', 'charger', 'hvac', 'other'] as const;

const panelProps = z
  .object({
    /** Number of positions (F1 … F`slots`). */
    slots: z.int().min(1).max(96).optional(),
    /** Main fuse in ampere. */
    mainFuse: z.number().positive().optional(),
    phases: z.literal([1, 3]).optional(),
  })
  .strict();

/**
 * Props per type. Every field is optional: what nobody has seen or entered stays unknown rather
 * than defaulting to a guess (principle 9). An outlet's number of sockets is `Device.count`.
 */
export const PowerProps = {
  outlet: z.object({ earthed: z.boolean().optional(), outdoor: z.boolean().optional() }).strict(),
  outlet_3phase: z
    .object({ rating: z.literal([16, 32]).optional(), outdoor: z.boolean().optional() })
    .strict(),
  switch: z.object({ variant: z.enum(SWITCH_VARIANTS).optional() }).strict(),
  wall_light: z.object({}).strict(),
  ceiling_light: z.object({}).strict(),
  emergency_light: z.object({}).strict(),
  junction_box: z.object({}).strict(),
  fixed_equipment: z
    .object({
      equipment: z.enum(EQUIPMENT_KINDS).optional(),
      powerKw: z.number().nonnegative().optional(),
    })
    .strict(),
  main_panel: panelProps,
  sub_panel: panelProps,
  breaker: z
    .object({
      /** Ampere. */
      rating: z.literal(BREAKER_RATINGS).optional(),
      poles: z.literal([1, 3]).optional(),
      /** Only meaningful at one pole. */
      phase: z.enum(PHASES).optional(),
      /** An RCD is only a kind here; which breakers it protects is not modelled yet. */
      kind: z.enum(BREAKER_KINDS).optional(),
      /** The circuit's name as printed in the panel ("Kök uttag"); the device label is its designation. */
      circuit: z.string().optional(),
    })
    .strict(),
} as const satisfies Record<PowerType, z.ZodType>;

export type BreakerProps = z.infer<typeof PowerProps.breaker>;
export type PanelProps = z.infer<typeof panelProps>;

/** Port kinds of the power domain. */
export const POWER_PORTS = {
  powerIn: 'power-in',
  powerOut: 'power-out',
  controlOut: 'control-out',
  controlIn: 'control-in',
} as const;

export const POWER_KINDS = { circuit: 'circuit', feeder: 'feeder', control: 'control' } as const;
export type PowerKind = (typeof POWER_KINDS)[keyof typeof POWER_KINDS];

/** Power flows through circuits and feeders, and from a panel to its breakers; control is not traced. */
export const POWER_TRACE_KINDS: readonly string[] = [
  POWER_KINDS.circuit,
  POWER_KINDS.feeder,
  CONTAINS,
];

const ports = (...kinds: string[]): PortDef[] => kinds.map((kind) => ({ kind }));

/** Typical Swedish mounting heights in metres, used when a device is placed without measuring. */
export const POWER_DEFAULT_HEIGHTS = {
  outlet: 0.25,
  outlet_3phase: 0.4,
  switch: 1.05,
  wall_light: 1.9,
  emergency_light: 2.2,
  junction_box: 2.2,
  fixed_equipment: 1.2,
  main_panel: 1.4,
  sub_panel: 1.4,
} as const satisfies Partial<Record<PowerType, number>>;

const deviceType = (
  type: PowerType,
  placements: DeviceTypeDef['placements'],
  defaultPorts: PortDef[],
): DeviceTypeDef => {
  const defaultHeight = (POWER_DEFAULT_HEIGHTS as Partial<Record<PowerType, number>>)[type];
  return {
    type,
    labelKey: `devices.types.${POWER_DOMAIN}.${type}`,
    icon: type,
    placements,
    ...(defaultHeight === undefined ? {} : { defaultHeight }),
    defaultPorts,
    props: PowerProps[type],
  };
};

const { powerIn, powerOut, controlIn, controlOut } = POWER_PORTS;

export const powerDeviceTypes: readonly DeviceTypeDef[] = [
  deviceType('outlet', ['wall'], ports(powerIn)),
  deviceType('outlet_3phase', ['wall'], ports(powerIn)),
  deviceType('switch', ['wall'], ports(powerIn, controlOut)),
  deviceType('wall_light', ['wall'], ports(powerIn, controlIn)),
  deviceType('ceiling_light', ['ceiling'], ports(powerIn, controlIn)),
  deviceType('emergency_light', ['wall', 'ceiling'], ports(powerIn)),
  deviceType('junction_box', ['wall', 'ceiling'], ports(powerIn, powerOut)),
  deviceType('fixed_equipment', ['floor', 'wall'], ports(powerIn)),
  deviceType('main_panel', ['wall', 'floor'], ports(powerIn)),
  deviceType('sub_panel', ['wall', 'floor'], ports(powerIn)),
  deviceType('breaker', ['container'], ports(powerOut)),
];

/** Types a person places on the plan; breakers are added in a panel instead. */
export const PLACEABLE_POWER_TYPES = POWER_TYPES.filter(
  (type): type is Exclude<PowerType, 'breaker'> => type !== 'breaker',
);
