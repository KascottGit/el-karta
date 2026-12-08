import {
  addDevice,
  applyEdit,
  generateProject,
  removeSpaceItem,
  type Device,
} from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { projectWith, pt, wall } from '@/features/floorplan/walls/test-fixtures';
import { DEVICE_ISSUE_CODES, deviceIssues, deviceIssuesOn, deviceTint } from './device-issues';
import { deviceTypeName } from './type-name';

const device = (
  id: string,
  placement: Device['placement'],
  extra: Partial<Device> = {},
): Device => ({
  id,
  domain: 'power',
  type: 'outlet',
  label: id,
  placement,
  props: {},
  ports: [],
  provenance: { status: 'manual' },
  ...extra,
});

describe('device issues', () => {
  it('flags a device whose wall is gone, keyed by device', () => {
    const { model, floorId } = projectWith([wall(pt(0, 0), pt(4, 0), 0.2, 'w')]);
    let next = applyEdit(
      model,
      addDevice(
        floorId,
        device('outlet', { kind: 'wall', wallId: 'w', offset: 1, height: 0.3, side: 'left' }),
      ),
    ).model;
    expect(deviceIssues(next.floors[floorId]!).size).toBe(0);
    next = applyEdit(next, removeSpaceItem(floorId, 'walls', 'w')).model;
    const issues = deviceIssues(next.floors[floorId]!);
    expect(issues.get('outlet')?.map((i) => i.code)).toEqual(['placement.wall-missing']);
    expect(deviceIssues(next.floors[floorId]!)).toBe(issues);
  });

  it('flags both devices of a taken slot and a missing room by the device', () => {
    const { model, floorId } = projectWith();
    let next = model;
    for (const d of [
      device('panel', { kind: 'floor', at: pt(1, 1) }, { type: 'main_panel' }),
      device('first', { kind: 'container', parentId: 'panel', slot: 0 }, { type: 'breaker' }),
      device('second', { kind: 'container', parentId: 'panel', slot: 0 }, { type: 'breaker' }),
      device('roomless', { kind: 'floor', at: pt(2, 2) }, { roomId: 'gone' }),
    ]) {
      next = applyEdit(next, addDevice(floorId, d)).model;
    }
    const issues = deviceIssues(next.floors[floorId]!);
    expect(issues.get('first')?.map((i) => i.code)).toEqual(['placement.slot-taken']);
    expect(issues.get('second')?.map((i) => i.code)).toEqual(['placement.slot-taken']);
    expect(issues.get('roomless')?.map((i) => i.code)).toEqual(['device.room-missing']);
    expect(issues.has('panel')).toBe(false);
  });

  it('has a Swedish message for every device issue', () => {
    for (const code of DEVICE_ISSUE_CODES) {
      const key = `issues.${code}`;
      expect(i18n.exists(key) || i18n.exists(`${key}_other`), code).toBe(true);
    }
    expect(i18n.t('issues.placement.wall-missing')).toBe(
      'Väggen som enheten sitter på finns inte.',
    );
  });
});

describe('deviceIssuesOn', () => {
  const unfed = () => {
    const model = structuredClone(generateProject('medium'));
    const [ground, upper] = Object.values(model.floors);
    const sub = Object.values(upper!.data.devices).find((d) => d.type === 'sub_panel')!;
    const feeders = model.project.data.crossFloorConnections;
    const feeder = Object.values(feeders).find((c) => c.toPortId === sub.ports[0]!.id)!;
    delete feeders[feeder.id];
    return { model, ground: ground!, upper: upper!, sub };
  };

  it('adds the power issues of the project to the devices on their own floor', () => {
    const { model, ground, upper, sub } = unfed();
    const issues = deviceIssuesOn(model, upper.id);
    expect(issues.get(sub.id)?.map((i) => i.code)).toEqual(['power.panel-no-feeder']);
    expect(deviceTint(issues, sub)).toBe('warning');
    const onGround = [...deviceIssuesOn(model, ground.id).values()].flat();
    expect(onGround.map((i) => i.code)).not.toContain('power.panel-no-feeder');
    expect(deviceIssuesOn(model, upper.id)).toBe(issues);
  });

  it('does not repeat what the floor already reports', () => {
    const { model, upper, sub } = unfed();
    const moved = structuredClone(model);
    const device = moved.floors[upper.id]!.data.devices[sub.id]!;
    device.roomId = 'gone';
    const codes = deviceIssuesOn(moved, upper.id)
      .get(sub.id)
      ?.map((i) => i.code);
    expect(codes).toEqual(['device.room-missing', 'power.panel-no-feeder']);
  });

  it('has a Swedish message for every power and connection code', () => {
    const codes = [
      'power.unassigned',
      'power.multiple-sources',
      'power.light-no-switch',
      'power.panel-no-feeder',
      'power.breaker-not-in-panel',
      'power.phase-imbalance',
      'connection.port-kind-mismatch',
      'connection.kind-unknown',
      'device.type-unknown',
      'device.props-invalid',
    ];
    for (const code of codes) {
      const key = `issues.${code}`;
      expect(i18n.exists(key) || i18n.exists(`${key}_other`), code).toBe(true);
    }
  });
});

describe('deviceTypeName', () => {
  it('names known types in Swedish and falls back to a generic name', () => {
    expect(deviceTypeName({ domain: 'power', type: 'outlet' })).toBe('Vägguttag');
    expect(deviceTypeName({ domain: 'furnishing', type: 'desk' })).toBe('Skrivbord');
    expect(deviceTypeName({ domain: 'power', type: 'flux_capacitor' })).toBe('Enhet');
    expect(deviceTypeName({ domain: 'unknown', type: 'thing' })).toBe('Enhet');
  });
});
