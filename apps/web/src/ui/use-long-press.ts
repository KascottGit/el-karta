import { useState } from 'react';

export const LONG_PRESS_MS = 500;
/** Movement (px) that turns a press into a scroll or drag, which never becomes a long press. */
const SLOP_PX = 10;

interface PressPoint {
  clientX: number;
  clientY: number;
}

export interface LongPressHandlers {
  onPointerDown(e: PressPoint): void;
  onPointerMove(e: PressPoint): void;
  onPointerUp(): void;
  onPointerLeave(): void;
  onPointerCancel(): void;
  /** A long touch (Android) or a right click; the browser's own menu never shows. */
  onContextMenu(e: { preventDefault(): void }): void;
}

export interface LongPress {
  handlers: LongPressHandlers;
  /** The last press fired the long press, so the click that ends it should do nothing. */
  fired(): boolean;
}

/** Calls `onLongPress` when a press is held still for `delay` ms. */
export function longPress(onLongPress: () => void, delay = LONG_PRESS_MS): LongPress {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: PressPoint | null = null;
  let fired = false;
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    start = null;
  };
  const fire = () => {
    stop();
    fired = true;
    onLongPress();
  };
  return {
    handlers: {
      onPointerDown: (e) => {
        stop();
        fired = false;
        start = { clientX: e.clientX, clientY: e.clientY };
        timer = setTimeout(fire, delay);
      },
      onPointerMove: (e) => {
        if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > SLOP_PX) {
          stop();
        }
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onContextMenu: (e) => {
        e.preventDefault();
        if (!fired) fire();
      },
    },
    fired: () => fired,
  };
}

/** `longPress` for a component. `onLongPress` is read once, so pass a stable function. */
export function useLongPress(onLongPress: () => void): LongPress {
  const [press] = useState(() => longPress(onLongPress));
  return press;
}
