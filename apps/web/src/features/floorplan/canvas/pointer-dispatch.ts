import type { Pt } from '@el-karta/core';
import { editorStore } from '../editor-store';
import type { CanvasContext, CanvasPointer, ResolvedExtensions } from './extension';
import { createGestureController, type PointerInput, type PointerKind } from './gestures';
import type { HandleHit } from './hit';
import { setMouseWorld } from './mouse-position';
import { panBy, pinchStep, screenToWorld, type Viewport } from './viewport';

const setView = (update: (vp: Viewport) => Viewport) => {
  const { viewport, setViewport } = editorStore.getState();
  setViewport(update(viewport));
};

/**
 * Routes gestures to the view (pan, pinch), to a handle when a drag starts on one, or else to the
 * active tool, which also gets long presses and the drags that follow them. DOM-free apart from the `handleAt` lookup, so it is unit-tested directly.
 */
export function createPointerDispatch({
  registry,
  ctx,
  handleAt,
  haptic,
}: {
  registry: ResolvedExtensions;
  ctx: CanvasContext;
  handleAt: (screen: Pt, kind: PointerKind) => HandleHit | null;
  /** A short vibration when a tool takes a long press, where the device has one. */
  haptic?: () => void;
}) {
  const tool = () => registry.tool(editorStore.getState().tool);
  let pressed: HandleHit | null = null;
  let dragging: HandleHit | 'tool' | null = null;

  const toCanvas = (p: PointerInput, afterLongPress = false): CanvasPointer => ({
    world: screenToWorld(editorStore.getState().viewport, p),
    screen: { x: p.x, y: p.y },
    kind: p.kind,
    shiftKey: p.shiftKey,
    altKey: p.altKey,
    modKey: p.modKey,
    onHandle: pressed !== null,
    ...(afterLongPress ? { afterLongPress: true as const } : {}),
  });

  const gestures = createGestureController({
    hover: (p) => {
      setMouseWorld(p.kind === 'touch' ? null : screenToWorld(editorStore.getState().viewport, p));
      tool().onHover?.(toCanvas(p), ctx);
    },
    tap: (p) => tool().onTap?.(toCanvas(p), ctx),
    doubleTap: (p) => {
      const t = tool();
      if (t.onDoubleTap) t.onDoubleTap(toCanvas(p), ctx);
      else t.onTap?.(toCanvas(p), ctx);
    },
    longPress: (start) => {
      if (!tool().onLongPress?.(toCanvas(start), ctx)) return false;
      haptic?.();
      return true;
    },
    dragStart: (start, p, afterLongPress) => {
      // A tool that took the long press gets the drag after it, even from a handle.
      if (pressed && !afterLongPress) {
        dragging = pressed;
        pressed.handle.onDragStart?.(pressed.payload as never, toCanvas(start), toCanvas(p), ctx);
        return true;
      }
      if (tool().onDragStart?.(toCanvas(start, afterLongPress), toCanvas(p, afterLongPress), ctx)) {
        dragging = 'tool';
        return true;
      }
      return false;
    },
    drag: (p) => {
      if (dragging === 'tool') tool().onDrag?.(toCanvas(p), ctx);
      else dragging?.handle.onDrag(dragging.payload as never, toCanvas(p), ctx);
    },
    dragEnd: (p) => {
      const ended = dragging;
      dragging = null;
      if (ended === 'tool') tool().onDragEnd?.(toCanvas(p), ctx);
      else ended?.handle.onDragEnd?.(ended.payload as never, toCanvas(p), ctx);
    },
    dragCancel: () => {
      const cancelled = dragging;
      dragging = null;
      if (cancelled === 'tool') tool().onDragCancel?.(ctx);
      else cancelled?.handle.onDragCancel?.(cancelled.payload as never, ctx);
    },
    pan: (dx, dy) => {
      setView((vp) => panBy(vp, dx, dy));
    },
    pinch: (prevA, prevB, a, b) => {
      setView((vp) => pinchStep(vp, prevA, prevB, a, b));
    },
  });

  return {
    get mode() {
      return gestures.mode;
    },
    down(p: PointerInput) {
      if (p.kind === 'touch') setMouseWorld(null);
      if (gestures.mode === 'idle' && p.button === 0 && !p.panKey) pressed = handleAt(p, p.kind);
      gestures.down(p);
      if (gestures.mode !== 'pending') pressed = null;
    },
    move(p: PointerInput) {
      gestures.move(p);
    },
    up(p: PointerInput) {
      gestures.up(p);
      if (gestures.mode === 'idle') pressed = null;
    },
    cancel(p: PointerInput) {
      gestures.cancel(p);
      if (gestures.mode === 'idle') pressed = null;
    },
    leave(p: PointerInput) {
      setMouseWorld(null);
      if (p.kind !== 'touch' && gestures.mode === 'idle') tool().onLeave?.(ctx);
    },
    /** Escape or unmount: cancels a tool or handle drag in progress. */
    cancelDrag(): boolean {
      pressed = null;
      return gestures.cancelDrag();
    },
  };
}

export type PointerDispatch = ReturnType<typeof createPointerDispatch>;
