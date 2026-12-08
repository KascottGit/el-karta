import { Circle } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TOOL } from '../editor-store';
import { resolveExtensions, type CanvasContext } from './extension';
import { handleEditorKey } from './use-editor-keyboard';

const ctx: CanvasContext = {
  floorId: 'f',
  itemAt: () => null,
  pxToWorld: (px) => px,
  zoomToFit: () => {},
  openFloor: () => {},
};

const setup = (enabled: boolean) => {
  const run = vi.fn();
  const registry = resolveExtensions([
    {
      id: 'x',
      tools: [
        { id: DEFAULT_TOOL, label: 'canvas.tools.select', icon: Circle, group: 'select', order: 0 },
      ],
      actions: [
        {
          id: 'copy',
          label: 'canvas.undo',
          icon: Circle,
          order: 0,
          modShortcut: 'c',
          enabled: () => enabled,
          run,
        },
      ],
    },
  ]);
  return { run, registry };
};

const ctrlC = { key: 'c', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Ctrl/Cmd shortcut actions', () => {
  const selection = (isCollapsed: boolean) => {
    vi.stubGlobal('window', { getSelection: () => ({ isCollapsed }) });
  };

  it('run and take the key when enabled and no text is selected', () => {
    selection(true);
    const { run, registry } = setup(true);
    expect(handleEditorKey(ctrlC as KeyboardEvent, ctx, registry)).toBe(true);
    expect(run).toHaveBeenCalledOnce();
  });

  it('leave the key to the browser when the action is disabled', () => {
    selection(true);
    const { run, registry } = setup(false);
    expect(handleEditorKey(ctrlC as KeyboardEvent, ctx, registry)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('leave the key to the browser while text is selected outside a field', () => {
    selection(false);
    const { run, registry } = setup(true);
    expect(handleEditorKey(ctrlC as KeyboardEvent, ctx, registry)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
