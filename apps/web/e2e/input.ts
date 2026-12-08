import type { CDPSession, Page } from '@playwright/test';
import type { Pt } from './app-modules';

/** Sends raw touch events, for drags and multi-finger gestures Playwright's touchscreen lacks. */
export const touch = (
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  points: Pt[],
) =>
  cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p, id) => ({ ...p, id })),
  });

/** Longer than the app's long press (`LONG_PRESS_MS`, 500 ms). */
export const LONG_PRESS_WAIT_MS = 650;

/** Holds one finger still at `at` until its long press fires, then lifts it. */
export async function fingerHold(cdp: CDPSession, at: Pt) {
  await touch(cdp, 'touchStart', [at]);
  await new Promise((done) => setTimeout(done, LONG_PRESS_WAIT_MS));
  await touch(cdp, 'touchEnd', []);
}

/**
 * One finger from `from` to `to` in ten steps, after a long press there with `hold`, held still at `to` before it lifts. Lifted while
 * moving, the drag would end in a fling, and Chrome drops the click of a tap that stops a fling.
 * `during` runs while the finger is held at `to`.
 */
export async function fingerDrag(
  cdp: CDPSession,
  from: Pt,
  to: Pt,
  during?: () => Promise<void>,
  { hold = false }: { hold?: boolean } = {},
) {
  await touch(cdp, 'touchStart', [from]);
  if (hold) await new Promise((done) => setTimeout(done, LONG_PRESS_WAIT_MS));
  for (let i = 1; i <= 10; i++) {
    await touch(cdp, 'touchMove', [
      { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 },
    ]);
  }
  await during?.();
  await new Promise((done) => setTimeout(done, 100));
  await touch(cdp, 'touchMove', [to]);
  await touch(cdp, 'touchEnd', []);
}

/** Taps, drags and button presses, so one test body runs with a mouse and with a finger. */
export interface Input {
  tap(at: Pt): Promise<void>;
  /** `during` runs while the pointer is held at `to`, before it lets go. */
  drag(from: Pt, to: Pt, during?: () => Promise<void>): Promise<void>;
  /** Moves the view: the middle button with a mouse (a plain drag draws a box), one finger on touch. */
  pan(from: Pt, to: Pt): Promise<void>;
  button(name: string): Promise<void>;
}

export const mouse = (page: Page): Input => ({
  tap: (at) => page.mouse.click(at.x, at.y),
  drag: async (from, to, during) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await during?.();
    await page.mouse.up();
  },
  pan: async (from, to) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down({ button: 'middle' });
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up({ button: 'middle' });
  },
  button: (name) => page.getByRole('button', { name, exact: true }).click(),
});

export async function finger(page: Page): Promise<Input> {
  const cdp = await page.context().newCDPSession(page);
  return {
    tap: (at) => page.touchscreen.tap(at.x, at.y),
    drag: (from, to, during) => fingerDrag(cdp, from, to, during),
    pan: (from, to) => fingerDrag(cdp, from, to),
    button: (name) => page.getByRole('button', { name, exact: true }).tap(),
  };
}
