import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS, longPress } from './use-long-press';

const at = (clientX: number, clientY = 0) => ({ clientX, clientY });

describe('longPress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires once a press is held still, and marks the press so its click does nothing', () => {
    const fn = vi.fn();
    const press = longPress(fn);
    press.handlers.onPointerDown(at(0));
    press.handlers.onPointerMove(at(4));
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledOnce();
    press.handlers.onPointerUp();
    expect(press.fired()).toBe(true);
    press.handlers.onPointerDown(at(0));
    expect(press.fired()).toBe(false);
  });

  it('does not fire for a short tap, a moved press or a cancelled one', () => {
    const fn = vi.fn();
    const press = longPress(fn);
    press.handlers.onPointerDown(at(0));
    press.handlers.onPointerUp();
    press.handlers.onPointerDown(at(0));
    press.handlers.onPointerMove(at(20));
    press.handlers.onPointerDown(at(0));
    press.handlers.onPointerCancel();
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(fn).not.toHaveBeenCalled();
    expect(press.fired()).toBe(false);
  });

  it('fires on a context menu once, and always stops the browser menu', () => {
    const fn = vi.fn();
    const press = longPress(fn);
    const preventDefault = vi.fn();
    press.handlers.onPointerDown(at(0));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    press.handlers.onContextMenu({ preventDefault });
    expect(fn).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalled();
    press.handlers.onPointerDown(at(0));
    press.handlers.onContextMenu({ preventDefault });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
