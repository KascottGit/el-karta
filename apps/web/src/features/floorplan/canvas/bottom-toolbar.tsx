import { Ellipsis, type LucideIcon } from 'lucide-react';
import { useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { useLongPress } from '@/ui/use-long-press';
import { cn } from '@/ui/utils';
import { useEditorStore } from '../editor-store';
import { switchTool } from './commands';
import type { CanvasContext, ResolvedExtensions } from './extension';
import { shownTool, useLastTool, type ToolbarLayout, type ToolSlot } from './tool-groups';
import { MoreMenu, ToolMenuItems } from './toolbar';

/**
 * The phone's toolbar under the canvas, 56 px over the safe area (ADR 0012): one button per `bar`
 * group showing the group's last used tool, then "Mer" with the other groups and the actions.
 */
export function BottomToolbar({
  ctx,
  registry,
  layout,
}: {
  ctx: CanvasContext;
  registry: ResolvedExtensions;
  layout: ToolbarLayout;
}) {
  const { t } = useTranslation();
  const label = t('canvas.toolGroups.more');
  const moreActive = useEditorStore((s) =>
    layout.more.some((g) => g.tools.some((x) => x.id === s.tool)),
  );
  return (
    <div
      role="toolbar"
      aria-label={t('canvas.toolbar')}
      className="flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 border-t bg-background px-1 pb-[env(safe-area-inset-bottom)]"
    >
      {layout.bar.map((slot) => (
        <GroupButton key={slot.group} slot={slot} registry={registry} ctx={ctx} />
      ))}
      {(layout.more.length > 0 || layout.actions.length > 0) && (
        <MoreMenu
          ctx={ctx}
          registry={registry}
          slots={layout.more}
          actions={layout.actions}
          side="top"
        >
          <BarButton icon={Ellipsis} label={label} pressed={moreActive} />
        </MoreMenu>
      )}
    </div>
  );
}

/**
 * A group's button: a tap uses the tool it shows; a second tap while that tool is active, or a
 * long press, lists the group's tools. A group of one tool only ever activates it.
 */
function GroupButton({
  slot,
  registry,
  ctx,
}: {
  slot: ToolSlot;
  registry: ResolvedExtensions;
  ctx: CanvasContext;
}) {
  const { t } = useTranslation();
  const active = useEditorStore((s) => s.tool);
  const tool = shownTool(slot, active, useLastTool(slot.group));
  const pressed = tool.id === active;
  const label = t(`canvas.toolGroups.${slot.group}`);
  const [open, setOpen] = useState(false);
  const several = slot.tools.length > 1;
  const longPress = useLongPress(() => {
    setOpen(true);
  });

  // A press on the button while its menu is open only closes the menu. The open menu takes that
  // pointerdown as one outside it, and the click that follows must not open it again.
  const openAtPress = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const press = () => {
    const wasOpen = openAtPress.current;
    openAtPress.current = false;
    if (longPress.fired() || wasOpen) return;
    if (pressed && several) setOpen(true);
    else switchTool(tool.id, registry, ctx);
  };
  const button = (props: ComponentProps<'button'>) => (
    <BarButton
      icon={tool.icon}
      label={label}
      pressed={pressed}
      title={t(tool.label)}
      data-tool={tool.id}
      more={several}
      onClick={press}
      {...props}
    />
  );
  if (!several) return button({});

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        {button({
          ...longPress.handlers,
          ref: trigger,
          // The menu's own trigger opens on press; this button uses the tool first.
          onPointerDown: (e) => {
            e.preventDefault();
            openAtPress.current = open;
            longPress.handlers.onPointerDown(e);
          },
          onKeyDown: (e: KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            press();
          },
        })}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="center"
        onPointerDownOutside={(e) => {
          const { clientX: x, clientY: y } = e.detail.originalEvent;
          const r = trigger.current?.getBoundingClientRect();
          if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            openAtPress.current = true;
          }
        }}
      >
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <ToolMenuItems slot={slot} registry={registry} ctx={ctx} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Icon over a short label; the group's name is its accessible name. */
function BarButton({
  icon: Icon,
  label,
  pressed,
  more = false,
  className,
  ...props
}: ComponentProps<'button'> & {
  icon: LucideIcon;
  label: string;
  pressed: boolean;
  /** The group has more tools, listed by a second tap or a long press. */
  more?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        'group flex min-w-0 flex-1 touch-manipulation flex-col items-center justify-center gap-0.5 text-[11px] leading-4 font-medium text-muted-foreground outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:text-primary',
        className,
      )}
      {...props}
    >
      <span className="relative flex h-8 w-14 items-center justify-center rounded-full group-aria-expanded:bg-muted group-aria-pressed:bg-primary/12">
        <Icon aria-hidden className="size-5" />
        {more && (
          <span
            aria-hidden
            className="absolute right-3 bottom-1 size-1.5 bg-current [clip-path:polygon(100%_0,100%_100%,0_100%)]"
          />
        )}
      </span>
      <span className="max-w-full truncate px-0.5">{label}</span>
    </button>
  );
}
