import { Circle } from 'lucide-react';
import { beforeEach, describe, expect, it } from 'vitest';
import { extensions } from '../extensions';
import { DEFAULT_TOOL } from '../editor-store';
import {
  resolveExtensions,
  TOOL_GROUPS,
  type Action,
  type Tool,
  type ToolGroup,
} from './extension';
import { FLOATING_ACTIONS, shownTool, toolbarLayout, toolMemory } from './tool-groups';

const tool = (id: string, group: ToolGroup, order: number, primary = false): Tool => ({
  id,
  label: 'canvas.tools.select',
  icon: Circle,
  group,
  order,
  ...(primary ? { primary } : {}),
});
const action = (id: string, order: number): Action => ({
  id,
  label: 'canvas.undo',
  icon: Circle,
  order,
  run: () => {},
});

const registry = resolveExtensions([
  {
    id: 'test',
    tools: [
      tool(DEFAULT_TOOL, 'select', 0),
      tool('photo', 'capture', 93),
      tool('wall', 'draw', 10),
      tool('move-wall', 'draw', 11),
      tool('furniture', 'devices', 40),
      tool('power', 'devices', 41, true),
      tool('grid', 'setup', 70),
      { ...tool('paste', 'devices', 90), hidden: true },
    ],
    actions: [action('undo', 0), action('redo', 1), action('delete', 10), action('ai', 50)],
  },
]);

describe('toolbarLayout', () => {
  const layout = toolbarLayout(registry);
  const ids = (slots: typeof layout.bar) => slots.map((s) => [s.group, s.tools.map((t) => t.id)]);

  it('puts select first and the bar groups with tools in the bottom toolbar, in group order', () => {
    expect(ids(layout.bar)).toEqual([
      ['select', [DEFAULT_TOOL]],
      ['draw', ['wall', 'move-wall']],
      ['devices', ['furniture', 'power']],
    ]);
  });

  it('lists the other groups under "Mer" and every group on the desktop toolbar', () => {
    expect(ids(layout.more)).toEqual([
      ['capture', ['photo']],
      ['setup', ['grid']],
    ]);
    expect(layout.groups.map((s) => s.group)).toEqual([
      'select',
      'draw',
      'devices',
      'capture',
      'setup',
    ]);
  });

  it('keeps undo, redo and zoom to fit out of the menu', () => {
    expect(layout.actions.map((a) => a.id)).toEqual(['delete', 'ai']);
  });

  it('places every registered tool and menu action of the app exactly once', () => {
    const app = resolveExtensions(extensions);
    const appLayout = toolbarLayout(app);
    const placed = [...appLayout.bar, ...appLayout.more].flatMap((s) => s.tools.map((t) => t.id));
    const listed = app.tools.filter((t) => !t.hidden);
    expect(placed.toSorted()).toEqual(listed.map((t) => t.id).toSorted());
    expect(appLayout.groups.flatMap((s) => s.tools)).toHaveLength(listed.length);
    expect(appLayout.bar[0]?.tools.map((t) => t.id)).toEqual([DEFAULT_TOOL]);
    expect(appLayout.bar.map((s) => s.group)).toEqual(
      TOOL_GROUPS.filter((g) => g.bar).map((g) => g.id),
    );
    for (const id of FLOATING_ACTIONS) expect(app.actions.some((a) => a.id === id)).toBe(true);
    expect(appLayout.actions.some((a) => FLOATING_ACTIONS.has(a.id))).toBe(false);
    expect(appLayout.actions.map((a) => a.id)).toContain('delete');
  });
});

describe('shownTool', () => {
  const [, draw, devices] = toolbarLayout(registry).bar;

  it('shows the active tool when it is in the group', () => {
    expect(shownTool(draw!, 'move-wall', 'wall').id).toBe('move-wall');
  });

  it('else the last used tool of the group', () => {
    expect(shownTool(draw!, DEFAULT_TOOL, 'move-wall').id).toBe('move-wall');
  });

  it('else the primary tool, else the first', () => {
    expect(shownTool(devices!, DEFAULT_TOOL, undefined).id).toBe('power');
    expect(shownTool(draw!, DEFAULT_TOOL, undefined).id).toBe('wall');
    expect(shownTool(draw!, DEFAULT_TOOL, 'no-longer-registered').id).toBe('wall');
  });
});

describe('toolMemory', () => {
  beforeEach(() => {
    toolMemory.setState({ last: {} });
  });

  it('remembers the last tool per group', () => {
    const { remember } = toolMemory.getState();
    remember({ id: 'move-wall', group: 'draw' });
    remember({ id: 'power', group: 'devices' });
    remember({ id: 'wall', group: 'draw' });
    expect(toolMemory.getState().last).toEqual({ draw: 'wall', devices: 'power' });
  });
});
