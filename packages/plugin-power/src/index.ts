import type { DomainPlugin, PhotoHint } from '@el-karta/core';
import { powerLinked } from './linked.ts';
import { validatePower } from './validate.ts';
import { breakerLabelTemplate, panelContainers } from './containers.ts';
import {
  POWER_DOMAIN,
  POWER_KINDS,
  POWER_PORTS,
  POWER_TRACE_KINDS,
  powerDeviceTypes,
  SWITCH_VARIANTS,
} from './types.ts';

export * from './types.ts';
export * from './containers.ts';
export * from './queries.ts';
export * from './edits.ts';
export * from './validate.ts';
export * from './linked.ts';
export * from './circuit-rows.ts';
export * from './circuit-import.ts';

const photoHints: readonly PhotoHint[] = [
  {
    type: 'outlet',
    description:
      'Wall socket outlet (Schuko type F in Sweden), usually low on the wall or above a kitchen counter. Count the sockets in one frame.',
    countable: true,
  },
  {
    type: 'switch',
    description:
      'Light switch on the wall, usually near a door at about hand height. A double switch has two rockers; a dimmer has a knob or a single large rocker marked as such.',
    visibleProps: { variant: SWITCH_VARIANTS },
  },
  {
    type: 'wall_light',
    description: 'Light fitting mounted on a wall (sconce, under-cabinet light counts too).',
  },
  {
    type: 'ceiling_light',
    description:
      'Light fitting on or hanging from the ceiling, including a bare ceiling outlet (DCL) or hook.',
  },
];

const { powerIn, powerOut, controlIn, controlOut } = POWER_PORTS;

/**
 * Panels, breakers and the loads they feed. A breaker is the circuit: `circuit` runs from a
 * `power-out` (breaker, junction box) to a load, `feeder` from a breaker to a panel, and `control`
 * from a switch to its lights. Tracing follows power through panels to their breakers, not control.
 */
export const powerPlugin: DomainPlugin = {
  id: POWER_DOMAIN,
  nameKey: 'power.name',
  deviceTypes: powerDeviceTypes,
  connectionKinds: [
    {
      kind: POWER_KINDS.circuit,
      labelKey: 'power.kinds.circuit',
      fromPortKinds: [powerOut],
      toPortKinds: [powerIn],
    },
    {
      kind: POWER_KINDS.feeder,
      labelKey: 'power.kinds.feeder',
      fromPortKinds: [powerOut],
      toPortKinds: [powerIn],
    },
    {
      kind: POWER_KINDS.control,
      labelKey: 'power.kinds.control',
      fromPortKinds: [controlOut],
      toPortKinds: [controlIn],
    },
  ],
  traceKinds: POWER_TRACE_KINDS,
  containerTypes: panelContainers,
  labelTemplates: [breakerLabelTemplate],
  validate: validatePower,
  linked: powerLinked,
  aiHints: { photo: photoHints },
};
