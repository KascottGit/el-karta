import type { Id } from '../schemas/index.ts';
import type { PluginRegistry } from './registry.ts';
import type { LinkedContext, LinkedMode, LinkedSet } from './types.ts';

/** The linked set of a device from the plugin owning its domain, or null when it has none. */
export function linkedSet(
  registry: PluginRegistry,
  ctx: LinkedContext,
  deviceId: Id,
  mode: LinkedMode,
): LinkedSet | null {
  if (!ctx.graph.hasNode(deviceId)) return null;
  const domain = ctx.graph.getNodeAttribute(deviceId, 'domain');
  return registry.plugin(domain)?.linked?.(ctx, deviceId, mode) ?? null;
}
