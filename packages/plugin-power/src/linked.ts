import {
  directlyConnected,
  trace,
  type Id,
  type LinkedContext,
  type LinkedMode,
  type LinkedSet,
  type TraceResult,
} from '@el-karta/core';
import { isPanelType, POWER_DOMAIN, POWER_KINDS, POWER_TRACE_KINDS } from './types.ts';

const TRACED: ReadonlySet<string> = new Set(POWER_TRACE_KINDS);

const walk = (ctx: LinkedContext, start: Id, direction: 'upstream' | 'downstream') =>
  trace(ctx.graph, start, { domain: POWER_DOMAIN, kinds: TRACED, direction });

const byDepth = (result: TraceResult): Id[] =>
  [...result.steps.values()]
    .filter((step) => step.depth > 0)
    .sort((a, b) => a.depth - b.depth)
    .map((step) => step.deviceId);

const typeOf = (ctx: LinkedContext, id: Id) => ctx.graph.getNodeAttribute(id, 'type');

/**
 * A device that feeds something shows everything below it, by depth, and in `both` mode also its
 * path to the root. A leaf load shows its path and the rest of its circuit: everything its breaker
 * feeds, or without a breaker upstream, everything the topmost device feeding it feeds. An empty
 * breaker or panel shows only its path.
 */
export function powerLinked(ctx: LinkedContext, focus: Id, mode: LinkedMode): LinkedSet {
  const upstream = byDepth(walk(ctx, focus, 'upstream'));
  const onPath = new Set(upstream);
  const fed = byDepth(walk(ctx, focus, 'downstream')).filter(
    (id) => id !== focus && !onPath.has(id),
  );
  const feeds = fed.length > 0;
  const path = feeds && mode === 'downstream' ? [] : upstream;
  const circuit = feeds ? fed : leafCircuit(ctx, focus, upstream);
  const taken = new Set([focus, ...path, ...circuit]);
  const control = directlyConnected(ctx.graph, focus, POWER_DOMAIN, POWER_KINDS.control).filter(
    (id) => !taken.has(id),
  );
  return { focus, path, circuit, control, toggles: feeds && upstream.length > 0 };
}

function leafCircuit(ctx: LinkedContext, focus: Id, path: readonly Id[]): Id[] {
  const type = typeOf(ctx, focus);
  if (type === 'breaker' || isPanelType(type)) return [];
  const head = path.find((id) => typeOf(ctx, id) === 'breaker') ?? path.at(-1) ?? focus;
  const onPath = new Set(path);
  return byDepth(walk(ctx, head, 'downstream')).filter((id) => id !== focus && !onPath.has(id));
}
