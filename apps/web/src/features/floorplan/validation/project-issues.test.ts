import { generateProject } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { projectIssuesByFloor, projectIssuesOn } from './project-issues';

describe('projectIssuesByFloor', () => {
  it('runs once per model and shows a cross-floor issue on its target device floor', () => {
    const model = generateProject('medium');
    expect(projectIssuesByFloor(model)).toBe(projectIssuesByFloor(model));
    const [ground, upper] = Object.values(model.floors);
    const sub = Object.values(upper!.data.devices).find((d) => d.type === 'sub_panel')!;
    const broken = structuredClone(model);
    const feeder = Object.values(broken.project.data.crossFloorConnections).find(
      (c) => c.toPortId === sub.ports[0]!.id,
    )!;
    feeder.kind = 'control';
    const code = 'connection.port-kind-mismatch';
    expect(projectIssuesOn(model, upper!.id).map((i) => i.code)).not.toContain(code);
    expect(projectIssuesOn(broken, upper!.id).map((i) => i.code)).toContain(code);
    expect(projectIssuesOn(broken, ground!.id).map((i) => i.code)).not.toContain(code);
  });
});
