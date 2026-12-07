import { Ellipsis } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { FloatingButtons, IconButton } from '@/ui/icon-button';
import { PEEK_PX } from '@/ui/sheet-snap';
import { useEditorStore } from '../editor-store';
import { redoAction, undoAction, zoomToFitAction } from './base-extension';
import { switchTool } from './commands';
import type { Action, CanvasContext, MessageKey, ResolvedExtensions } from './extension';
import type { ToolbarLayout, ToolSlot } from './tool-groups';
import { useCanvasState } from './use-canvas-state';

function useLabel(label: MessageKey, shortcut: string | undefined) {
  const { t } = useTranslation();
  const text = t(label);
  return { text, title: shortcut ? `${text} (${shortcut.toUpperCase()})` : text };
}

const Separator = () => <div className="mx-1 h-6 w-px shrink-0 bg-border" aria-hidden />;

/** The desktop toolbar: every tool, grouped as on a phone, then "Mer" with the menu actions. */
export function Toolbar({
  ctx,
  registry,
  layout,
}: {
  ctx: CanvasContext;
  registry: ResolvedExtensions;
  layout: ToolbarLayout;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="toolbar"
      aria-label={t('canvas.toolbar')}
      className="flex h-12 shrink-0 items-center gap-0.5 overflow-x-auto border-b px-2"
    >
      {layout.groups.map((slot, i) => (
        <Fragment key={slot.group}>
          {i > 0 && <Separator />}
          <div
            role="group"
            aria-label={t(`canvas.toolGroups.${slot.group}`)}
            className="flex items-center gap-0.5"
          >
            {slot.tools.map((tool) => (
              <ToolButton key={tool.id} toolId={tool.id} registry={registry} ctx={ctx} />
            ))}
          </div>
        </Fragment>
      ))}
      {layout.actions.length > 0 && (
        <div className="ml-auto flex items-center">
          <MoreMenu ctx={ctx} registry={registry} slots={[]} actions={layout.actions} desktop>
            <IconButton
              aria-label={t('canvas.toolGroups.more')}
              title={t('canvas.toolGroups.more')}
            >
              <Ellipsis aria-hidden />
            </IconButton>
          </MoreMenu>
        </div>
      )}
    </div>
  );
}

function ToolButton({
  toolId,
  registry,
  ctx,
}: {
  toolId: string;
  registry: ResolvedExtensions;
  ctx: CanvasContext;
}) {
  const tool = registry.tool(toolId);
  const active = useEditorStore((s) => s.tool === tool.id);
  const { text, title } = useLabel(tool.label, tool.shortcut);
  return (
    <IconButton
      aria-label={text}
      aria-pressed={active}
      title={title}
      className="aria-pressed:bg-primary aria-pressed:text-primary-foreground"
      onClick={() => {
        switchTool(tool.id, registry, ctx);
      }}
    >
      <tool.icon aria-hidden />
    </IconButton>
  );
}

/** The tools of one group as menu entries, the active one checked. */
export function ToolMenuItems({
  slot,
  registry,
  ctx,
  desktop = false,
}: {
  slot: ToolSlot;
  registry: ResolvedExtensions;
  ctx: CanvasContext;
  desktop?: boolean;
}) {
  const { t } = useTranslation();
  const active = useEditorStore((s) => s.tool);
  return (
    <DropdownMenuRadioGroup
      value={active}
      onValueChange={(id) => {
        switchTool(id, registry, ctx);
      }}
    >
      {slot.tools.map((tool) => (
        <DropdownMenuRadioItem
          key={tool.id}
          value={tool.id}
          aria-keyshortcuts={tool.shortcut?.toUpperCase()}
        >
          <tool.icon aria-hidden />
          {t(tool.label)}
          {desktop && tool.shortcut && (
            <DropdownMenuShortcut aria-hidden>{tool.shortcut.toUpperCase()}</DropdownMenuShortcut>
          )}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

function ActionMenuItem({
  action,
  ctx,
  desktop,
}: {
  action: Action;
  ctx: CanvasContext;
  desktop: boolean;
}) {
  const enabled = useCanvasState((editor, model) => action.enabled?.(editor, model) ?? true);
  const { t } = useTranslation();
  return (
    <DropdownMenuItem
      disabled={!enabled}
      aria-keyshortcuts={action.shortcut?.toUpperCase()}
      onSelect={() => {
        action.run(ctx);
      }}
    >
      <action.icon aria-hidden />
      {t(action.label)}
      {desktop && action.shortcut && (
        <DropdownMenuShortcut aria-hidden>{action.shortcut.toUpperCase()}</DropdownMenuShortcut>
      )}
    </DropdownMenuItem>
  );
}

/** "Mer": the given groups' tools under their group names, then the menu actions. */
export function MoreMenu({
  ctx,
  registry,
  slots,
  actions,
  desktop = false,
  side = 'bottom',
  children,
}: {
  ctx: CanvasContext;
  registry: ResolvedExtensions;
  slots: readonly ToolSlot[];
  actions: readonly Action[];
  desktop?: boolean;
  side?: 'top' | 'bottom';
  /** The trigger button. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="end">
        {slots.map((slot, i) => (
          <Fragment key={slot.group}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{t(`canvas.toolGroups.${slot.group}`)}</DropdownMenuLabel>
            <ToolMenuItems slot={slot} registry={registry} ctx={ctx} desktop={desktop} />
          </Fragment>
        ))}
        {slots.length > 0 && actions.length > 0 && <DropdownMenuSeparator />}
        {actions.map((action) => (
          <ActionMenuItem key={action.id} action={action} ctx={ctx} desktop={desktop} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FloatingAction({ action, ctx }: { action: Action; ctx: CanvasContext }) {
  const enabled = useCanvasState((editor, model) => action.enabled?.(editor, model) ?? true);
  const { text, title } = useLabel(action.label, action.shortcut);
  return (
    <IconButton
      variant="floating"
      aria-label={text}
      title={title}
      disabled={!enabled}
      onClick={() => {
        action.run(ctx);
      }}
    >
      <action.icon aria-hidden />
    </IconButton>
  );
}

/**
 * Undo, redo and zoom to fit as floating buttons over the canvas area (ADR 0012). On a phone undo
 * and redo sit at the top right and zoom to fit at the bottom right, just above the sheet at peek;
 * on a desktop all three sit at the bottom left, clear of the floating panel. Zoom to fit is only
 * there while the 2D canvas is; the 3D view has its own.
 */
export function CanvasActions({
  ctx,
  desktop,
  canvas2d,
}: {
  ctx: CanvasContext;
  desktop: boolean;
  canvas2d: boolean;
}) {
  const fit = canvas2d && <FloatingAction action={zoomToFitAction} ctx={ctx} />;
  const history = (
    <>
      <FloatingAction action={undoAction} ctx={ctx} />
      <FloatingAction action={redoAction} ctx={ctx} />
    </>
  );
  if (desktop) {
    return (
      <FloatingButtons className="bottom-2 left-2 flex-row">
        {history}
        {fit}
      </FloatingButtons>
    );
  }
  return (
    <>
      <FloatingButtons className="top-2 right-2">{history}</FloatingButtons>
      {fit && (
        <FloatingButtons className="right-2" style={{ bottom: PEEK_PX + 8 }}>
          {fit}
        </FloatingButtons>
      )}
    </>
  );
}
