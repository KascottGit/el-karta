import type { z } from 'zod';
import type { ModelGraph } from '../graph/graph.ts';
import type { Device, Id, Model, PlacementKind } from '../schemas/index.ts';
import type { Issue } from '../validation/issue.ts';

export interface PortDef {
  kind: string;
  /** Defaults to the device's own domain; a printer has a power port and a network port. */
  domain?: string;
  labelKey?: string;
}

export interface DeviceTypeDef {
  type: string;
  labelKey: string;
  icon: string;
  placements: readonly PlacementKind[];
  defaultHeight?: number;
  defaultPorts: readonly PortDef[];
  props: z.ZodType;
  /** Port pairs that conduct through the device (a patch panel's front/back port). Absent: all ports are joined. */
  portLinks?: (device: Device) => Iterable<readonly [string, string]>;
}

export interface ConnectionKindDef {
  kind: string;
  labelKey: string;
  fromPortKinds: readonly string[];
  toPortKinds: readonly string[];
}

export interface ContainerTypeDef {
  deviceType: string;
  accepts: readonly string[];
  /** Positions the container shows; `children` are the devices placed in it now. */
  slotCount: (device: Device, children: readonly Device[]) => number;
}

export interface LabelTemplate {
  id: string;
  labelKey: string;
  /** `{n}` is a number (a slot is `n` = slot + 1), `{parent}` the container's label: `{parent}-F{n}`. */
  pattern: string;
  deviceTypes: readonly string[];
}

/**
 * What photo detection (M11) may report for one device type. Text is English, for the prompt; the
 * type's placements and default height come from its `DeviceTypeDef`.
 */
export interface PhotoHint {
  type: string;
  /** What the device looks like, for the prompt. */
  description: string;
  /** Props the model may read off a photo, each with its allowed values. */
  visibleProps?: Readonly<Record<string, readonly string[]>>;
  /** Whether one device can hold several units side by side (a double outlet), as `Device.count`. */
  countable?: boolean;
}

/** Vocabulary a plugin gives the AI passes, so a new domain is detected without changing a pass. */
export interface AiHints {
  photo?: readonly PhotoHint[];
}

export interface DomainPlugin {
  id: string;
  nameKey: string;
  deviceTypes: readonly DeviceTypeDef[];
  connectionKinds: readonly ConnectionKindDef[];
  /** Connection kinds followed when tracing; include `CONTAINS` if a container conducts to its children. */
  traceKinds: readonly string[];
  validate?: (model: Model) => Issue[];
  /**
   * What a selected device of this plugin is joined to, for highlighting it in every view. A plugin
   * without a direction rule ignores `mode` and returns `toggles: false`.
   */
  linked?: (ctx: LinkedContext, deviceId: Id, mode: LinkedMode) => LinkedSet;
  labelTemplates?: readonly LabelTemplate[];
  containerTypes?: readonly ContainerTypeDef[];
  aiHints?: AiHints;
}

export interface LinkedContext {
  model: Model;
  graph: ModelGraph;
}

/**
 * Which way a device that feeds something is shown: `downstream` is only what it feeds, `both` adds
 * its upstream path. A device that feeds nothing is shown the same in both modes.
 */
export type LinkedMode = 'downstream' | 'both';

/** Device ids joined to `focus`; none of the lists holds the focus, and no id is in two lists. */
export interface LinkedSet {
  focus: Id;
  /** Upstream, ordered from the device feeding the focus to the root. */
  path: Id[];
  /** The rest of the focus's circuit or segment. */
  circuit: Id[];
  /** Devices joined by a link that is not traced, such as a switch and its lights. */
  control: Id[];
  /** True when the other mode gives a different set (the focus feeds something and is fed). */
  toggles: boolean;
}
