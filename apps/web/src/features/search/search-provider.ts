import type { Id, Model } from '@el-karta/core';
import type { ParseKeys, TFunction } from 'i18next';
import type { SelectionItem } from '@/features/floorplan/canvas/selection';

/** What picking a result shows: a device (through `focusDevice`), a plan item, or a grid cell. */
export type SearchTarget =
  | { kind: 'device'; deviceId: Id }
  | { kind: 'item'; floorId: Id; item: SelectionItem }
  | { kind: 'cell'; floorId: Id; x: string; y: string };

export interface SearchEntry {
  /** Unique within the provider. */
  key: string;
  /** What the query is matched against. */
  text: string;
  title: string;
  /** Floor and room, or what else tells two equal titles apart. */
  detail?: string;
  target: SearchTarget;
}

/** A group of search results, registered by an editor extension (`EditorExtension.search`). */
export interface SearchProvider {
  id: string;
  /** i18n key of the group's heading. */
  groupKey: ParseKeys;
  order: number;
  /** Entries built once per model and matched by text. */
  entries?: (model: Model, t: TFunction) => SearchEntry[];
  /** Results that depend on the query's shape, such as a grid cell `C4`. */
  query?: (model: Model, query: string, t: TFunction) => SearchEntry[];
}
