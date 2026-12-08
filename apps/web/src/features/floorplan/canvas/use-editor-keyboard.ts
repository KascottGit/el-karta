import { useEffect } from 'react';
import { modelStore } from '@/model/store';
import { editorStore } from '../editor-store';
import { cancel, deleteSelected, switchTool } from './commands';
import type { CanvasContext, ResolvedExtensions } from './extension';
import { resolveKey, type KeyCommand } from './keymap';

export const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

function run(command: KeyCommand, ctx: CanvasContext, registry: ResolvedExtensions) {
  switch (command.kind) {
    case 'cancel':
      cancel(registry, ctx);
      return;
    case 'delete':
      deleteSelected(ctx.floorId);
      return;
    case 'undo':
      modelStore.getState().undo();
      return;
    case 'redo':
      modelStore.getState().redo();
      return;
    case 'tool':
      switchTool(command.id, registry, ctx);
      return;
    case 'action': {
      const action = registry.actions.find((a) => a.id === command.id);
      if (action && (action.enabled?.(editorStore.getState(), modelStore.getState()) ?? true))
        action.run(ctx);
      return;
    }
  }
}

/**
 * Handles one key press; true when the editor took it (the caller then prevents the default). A
 * Ctrl/Cmd shortcut action (copy, paste) only takes the key when it is enabled and no text is
 * selected outside a field, so the browser's own copy still works in those cases.
 */
export function handleEditorKey(
  e: KeyboardEvent,
  ctx: CanvasContext,
  registry: ResolvedExtensions,
): boolean {
  if (registry.tool(editorStore.getState().tool).onKeyDown?.(e, ctx)) return true;
  const command = resolveKey(e, registry.shortcuts);
  if (!command) return false;
  if (command.kind === 'action' && (e.ctrlKey || e.metaKey)) {
    const action = registry.actions.find((a) => a.id === command.id);
    const enabled = action?.enabled?.(editorStore.getState(), modelStore.getState()) ?? true;
    const textSelected = !(window.getSelection()?.isCollapsed ?? true);
    if (!action || !enabled || textSelected) return false;
  }
  run(command, ctx, registry);
  return true;
}

/** Editor shortcuts on the window, except while typing in a field. The active tool sees each key first. */
export function useEditorKeyboard(ctx: CanvasContext, registry: ResolvedExtensions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isEditableTarget(e.target)) return;
      if (handleEditorKey(e, ctx, registry)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [ctx, registry]);
}
