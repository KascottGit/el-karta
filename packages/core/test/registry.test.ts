import { describe, expect, it } from 'vitest';
import {
  buildGraph,
  CONTAINS,
  createRegistry,
  fillLabel,
  linkedSet,
  RegistryError,
  type LinkedMode,
} from '../src/index.ts';
import { ModelBuilder } from './builder.ts';
import { testNetwork, testPower } from './plugins.ts';

describe('plugin registry', () => {
  it('looks up plugins, device types, connection kinds and trace kinds', () => {
    const registry = createRegistry([testPower, testNetwork]);
    expect(registry.plugin('network')).toBe(testNetwork);
    expect(registry.deviceType('power', 'breaker')?.placements).toEqual(['container']);
    expect(registry.deviceType('network', 'breaker')).toBeUndefined();
    expect(registry.connectionKind('power', 'control')?.toPortKinds).toEqual(['control-in']);
    expect(registry.traceKinds('power')).toEqual(new Set(['circuit', 'feeder', CONTAINS]));
    expect(registry.traceKinds('unknown').size).toBe(0);
  });

  it('rejects duplicate registrations', () => {
    expect(() => createRegistry([testPower, testPower])).toThrow(RegistryError);
    expect(() =>
      createRegistry([
        { ...testPower, deviceTypes: [...testPower.deviceTypes, testPower.deviceTypes[0]!] },
      ]),
    ).toThrow('Duplicate device type in power: main_panel');
  });

  it('resolves internal port links, or null when all ports are joined', () => {
    const registry = createRegistry([testPower, testNetwork]);
    const b = new ModelBuilder();
    const patch = b.floorDevice(0, 'patch_panel', ['front', 'back'], { domain: 'network' });
    const outlet = b.floorDevice(0, 'outlet', ['power-in']);
    const model = b.build();
    const device = (id: string) => Object.values(model.floors)[0]!.data.devices[id]!;
    const [front, back] = device(patch.id).ports;
    expect(registry.linkedPorts(device(patch.id), front!.id)).toEqual(new Set([back!.id]));
    expect(registry.linkedPorts(device(outlet.id), outlet.port('power-in'))).toBeNull();
  });
});

describe('linkedSet', () => {
  it('asks the device’s plugin in the given mode, and is null for unknown devices', () => {
    const modes: LinkedMode[] = [];
    const registry = createRegistry([
      {
        ...testPower,
        linked: (_ctx, focus, mode) => {
          modes.push(mode);
          return { focus, path: [], circuit: [], control: [], toggles: false };
        },
      },
      testNetwork,
    ]);
    const b = new ModelBuilder();
    const outlet = b.floorDevice(0, 'outlet', ['power-in']);
    const patch = b.floorDevice(0, 'patch_panel', ['front'], { domain: 'network' });
    const model = b.build();
    const ctx = { model, graph: buildGraph(model) };
    expect(linkedSet(registry, ctx, outlet.id, 'both')?.focus).toBe(outlet.id);
    expect(modes).toEqual(['both']);
    expect(linkedSet(registry, ctx, patch.id, 'both')).toBeNull();
    expect(linkedSet(registry, ctx, 'gone', 'downstream')).toBeNull();
  });
});

describe('fillLabel', () => {
  it('fills {n} and {parent} and leaves a placeholder without value', () => {
    expect(fillLabel('{parent}-F{n}', { n: 3, parent: 'C' })).toBe('C-F3');
    expect(fillLabel('UC2-F{n}', { n: 12 })).toBe('UC2-F12');
    expect(fillLabel('{parent}-F{n}', { n: 1 })).toBe('{parent}-F1');
  });
});
