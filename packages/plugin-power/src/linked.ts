import {
  directlyConnected,
  trace,
  type Id,
  type LinkedContext,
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
 * A load's circuit is everything its breaker feeds; a breaker's or panel's is everything below it.
 * Without a breaker upstream, the circuit hangs from the topmost device that feeds the focus.
 */
export function powerLinked(ctx: LinkedContext, focus: Id): LinkedSet {
  const path = byDepth(walk(ctx, focus, 'upstream'));
  const type = typeOf(ctx, focus);
  const head =
    type === 'breaker' || isPanelType(type)
      ? focus
      : (path.find((id) => typeOf(ctx, id) === 'breaker') ?? path.at(-1) ?? focus);
  const onPath = new Set(path);
  const circuit = byDepth(walk(ctx, head, 'downstream')).filter(
    (id) => id !== focus && !onPath.has(id),
  );
  const taken = new Set([focus, ...path, ...circuit]);
  const control = directlyConnected(ctx.graph, focus, POWER_DOMAIN, POWER_KINDS.control).filter(
    (id) => !taken.has(id),
  );
  return { focus, path, circuit, control };
}
