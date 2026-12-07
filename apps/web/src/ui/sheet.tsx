import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from './utils';
import { nextSnap, PEEK_PX, settle, snapHeights, type SheetSnap } from './sheet-snap';

/** Input types that take no typing, so focusing them brings up no on-screen keyboard. */
const NO_KEYBOARD = new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'button',
  'submit',
  'reset',
]);

export const opensKeyboard = (target: EventTarget) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && !NO_KEYBOARD.has(target.type));

/** Movement (px) after which a press on the grab handle is a drag rather than a tap. */
const TAP_SLOP = 6;

/**
 * A non-modal bottom sheet over its positioned parent, at `peek`, `half` or `full` height. It
 * overlays the parent instead of taking room from it, so the canvas below never resizes; the
 * parent stays interactive above it. Written here rather than taken from a library (ADR 0012).
 */
export function BottomSheet({
  snap,
  onSnapChange,
  label,
  className,
  children,
}: {
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const [container, setContainer] = useState(0);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const drag = useRef<{ y: number; height: number; moved: boolean; t: number; v: number } | null>(
    null,
  );

  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(() => {
      setContainer(parent.clientHeight);
    });
    observer.observe(parent);
    setContainer(parent.clientHeight);
    return () => {
      observer.disconnect();
    };
  }, []);

  const heights = snapHeights(container);
  const height = dragHeight ?? heights[snap];

  return (
    <section
      ref={ref}
      aria-label={label}
      data-snap={snap}
      style={{ height }}
      className={cn(
        'absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-2xl border-t bg-background shadow-[0_-4px_16px_rgb(0_0_0/0.10)]',
        dragHeight === null && 'transition-[height] duration-200 ease-out',
        className,
      )}
      onFocusCapture={(e) => {
        // The on-screen keyboard covers the lower half, so a focused field gets the whole sheet.
        if (opensKeyboard(e.target) && snap !== 'full') onSnapChange('full');
      }}
    >
      <button
        type="button"
        aria-label={t('sheet.resize')}
        className="mx-auto flex h-6 w-20 shrink-0 touch-none items-center justify-center"
        onClick={() => {
          if (!drag.current?.moved) onSnapChange(nextSnap(snap));
          drag.current = null;
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, height, moved: false, t: e.timeStamp, v: 0 };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dy = d.y - e.clientY;
          if (!d.moved && Math.abs(dy) < TAP_SLOP) return;
          const next = Math.min(heights.full, Math.max(PEEK_PX, d.height + dy));
          const dt = Math.max(1, e.timeStamp - d.t);
          d.v = (next - (dragHeight ?? d.height)) / dt;
          d.t = e.timeStamp;
          d.moved = true;
          setDragHeight(next);
        }}
        onPointerUp={() => {
          const d = drag.current;
          if (d?.moved && dragHeight !== null) onSnapChange(settle(dragHeight, d.v, container));
          setDragHeight(null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragHeight(null);
        }}
      >
        <span className="h-1.5 w-9 rounded-full bg-muted-foreground/40" />
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">{children}</div>
    </section>
  );
}
