import {
  checkAgainstPlugins,
  checkConnections,
  indexModel,
  type Id,
  type Issue,
  type Model,
} from '@el-karta/core';
import { registry } from '@/plugins';

const cache = new WeakMap<Model, ReadonlyMap<Id, readonly Issue[]>>();

/**
 * The model-wide issues `floorIssues` leaves out (connections, plugin rules), by the floor they are
 * shown on: their own `floorId`, or else the floor of the last device among their ids (a cross-floor
 * connection's target). One run per model, shared by every feature that shows issues.
 */
export function projectIssuesByFloor(model: Model): ReadonlyMap<Id, readonly Issue[]> {
  const cached = cache.get(model);
  if (cached) return cached;
  const index = indexModel(model);
  const byFloor = new Map<Id, Issue[]>();
  for (const issue of [...checkConnections(model), ...checkAgainstPlugins(model, registry)]) {
    const floorId =
      issue.floorId ??
      issue.ids.map((id) => index.deviceFloor.get(id)).findLast((f) => f !== undefined);
    if (floorId === undefined) continue;
    const list = byFloor.get(floorId);
    if (list) list.push(issue);
    else byFloor.set(floorId, [issue]);
  }
  cache.set(model, byFloor);
  return byFloor;
}

const none: readonly Issue[] = [];

export const projectIssuesOn = (model: Model, floorId: Id): readonly Issue[] =>
  projectIssuesByFloor(model).get(floorId) ?? none;
