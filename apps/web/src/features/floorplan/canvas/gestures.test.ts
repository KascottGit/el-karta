import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS } from '@/ui/use-long-press';
import { createGestureController, type GestureHandlers, type PointerInput } from './gestures';
import { pointerFixtures } from './pointer-fixtures';

const { mouse, touch, wait } = pointerFixtures();

function setup(options: { toolDrags?: boolean; takesLongPress?: boolean } = {}) {
  const calls: string[] = [];
  const handlers: GestureHandlers = {
    hover: (p) => calls.push(`hover ${p.x},${p.y}`),
    tap: (p) => calls.push(`tap ${p.x},${p.y}`),
    doubleTap: (p) => calls.push(`doubleTap ${p.x},${p.y}`),
    longPress: (p) => {
      calls.push(`longPress ${p.x},${p.y}`);
      return options.takesLongPress ?? false;
    },
    dragStart: vi.fn((start: PointerInput, p: PointerInput, afterLongPress: boolean) => {
      calls.push(
        `dragStart ${start.x},${start.y}→${p.x},${p.y}${afterLongPress ? ' after long press' : ''}`,
      );
      return options.toolDrags ?? false;
    }),
    drag: (p) => calls.push(`drag ${p.x},${p.y}`),
    dragEnd: (p) => calls.push(`dragEnd ${p.x},${p.y}`),
    dragCancel: () => calls.push('dragCancel'),
    pan: (dx, dy) => calls.push(`pan ${dx},${dy}`),
    pinch: (prevA, prevB, a, b) =>
      calls.push(`pinch ${prevA.x},${prevB.x}→${a.x},${b.x} ${a.y},${b.y}`),
  };
  return { calls, gestures: createGestureController(handlers) };
}

describe('gesture controller', () => {
  it('reports a press and release without movement as a tap, and hovers in between', () => {
    const { calls, gestures } = setup();
    gestures.move(mouse(5, 5, { buttons: 0 }));
    gestures.down(mouse(10, 10));
    gestures.move(mouse(12, 11));
    gestures.up(mouse(12, 11));
    wait(1000);
    gestures.move(mouse(20, 20, { buttons: 0 }));
    expect(calls).toEqual(['hover 5,5', 'tap 12,11', 'hover 20,20']);
  });

  it('turns a drag the tool does not take into a pan that includes the threshold distance', () => {
    const { calls, gestures } = setup();
    gestures.down(mouse(10, 10));
    gestures.move(mouse(20, 10));
    gestures.move(mouse(25, 13));
    gestures.up(mouse(25, 13));
    expect(calls).toEqual(['dragStart 10,10→20,10', 'pan 10,0', 'pan 5,3']);
    expect(gestures.mode).toBe('idle');
  });

  it('gives the drag to a tool that takes it', () => {
    const { calls, gestures } = setup({ toolDrags: true });
    gestures.down(mouse(0, 0));
    gestures.move(mouse(10, 0));
    gestures.move(mouse(20, 0));
    gestures.up(mouse(20, 0));
    expect(calls).toEqual(['dragStart 0,0→10,0', 'drag 10,0', 'drag 20,0', 'dragEnd 20,0']);
  });

  it('pans with the middle button or with space held, whatever the tool', () => {
    const { calls, gestures } = setup({ toolDrags: true });
    gestures.down(mouse(0, 0, { button: 1, buttons: 4 }));
    gestures.move(mouse(1, 2, { buttons: 4 }));
    gestures.up(mouse(1, 2, { button: 1, buttons: 0 }));
    gestures.down(mouse(0, 0, { panKey: true }));
    gestures.move(mouse(3, 4, { panKey: true }));
    gestures.up(mouse(3, 4));
    expect(calls).toEqual(['pan 1,2', 'pan 3,4']);
  });

  it('detects a double tap close in time and place', () => {
    const { calls, gestures } = setup();
    gestures.down(mouse(10, 10));
    gestures.up(mouse(10, 10));
    gestures.down(mouse(12, 10));
    gestures.up(mouse(12, 10));
    gestures.down(mouse(12, 10));
    gestures.up(mouse(12, 10));
    wait(1000);
    gestures.down(mouse(12, 10));
    gestures.up(mouse(12, 10));
    expect(calls).toEqual(['tap 10,10', 'doubleTap 12,10', 'tap 12,10', 'tap 12,10']);
  });

  it('cancels a drag on request and ignores its pointer until released', () => {
    const { calls, gestures } = setup({ toolDrags: true });
    expect(gestures.cancelDrag()).toBe(false);
    gestures.down(mouse(0, 0));
    gestures.move(mouse(10, 0));
    expect(gestures.cancelDrag()).toBe(true);
    gestures.move(mouse(30, 0));
    gestures.up(mouse(30, 0));
    gestures.move(mouse(40, 0, { buttons: 0 }));
    expect(calls).toEqual(['dragStart 0,0→10,0', 'drag 10,0', 'dragCancel', 'hover 40,0']);
  });

  it('ignores the right button', () => {
    const { calls, gestures } = setup();
    gestures.down(mouse(0, 0, { button: 2, buttons: 2 }));
    gestures.move(mouse(50, 50, { buttons: 2 }));
    gestures.up(mouse(50, 50, { button: 2 }));
    expect(calls).toEqual([]);
  });

  it('pinches with two fingers, then keeps panning with the one left', () => {
    const { calls, gestures } = setup();
    gestures.down(touch(1, 100, 100));
    gestures.down(touch(2, 200, 100));
    gestures.move(touch(2, 300, 100));
    gestures.move(touch(1, 90, 110));
    gestures.up(touch(1, 90, 110));
    gestures.move(touch(2, 310, 120));
    gestures.up(touch(2, 310, 120));
    expect(calls).toEqual([
      'pinch 100,200→100,300 100,100',
      'pinch 100,300→90,300 110,100',
      'pan 10,20',
    ]);
    expect(gestures.mode).toBe('idle');
  });

  it('cancels a tool drag when a second finger lands, and never taps', () => {
    const { calls, gestures } = setup({ toolDrags: true });
    gestures.down(touch(1, 0, 0));
    gestures.move(touch(1, 20, 0));
    gestures.down(touch(2, 100, 0));
    gestures.up(touch(2, 100, 0));
    gestures.up(touch(1, 20, 0));
    expect(calls).toEqual(['dragStart 0,0→20,0', 'drag 20,0', 'dragCancel']);
  });

  it('uses a larger drag threshold for touch, so a shaky tap is still a tap', () => {
    const { calls, gestures } = setup();
    gestures.down(touch(1, 0, 0));
    gestures.move(touch(1, 5, 5));
    gestures.up(touch(1, 5, 5));
    expect(calls).toEqual(['tap 5,5']);
  });

  it('ends a tool drag with dragCancel when the browser cancels the pointer', () => {
    const { calls, gestures } = setup({ toolDrags: true });
    gestures.down(mouse(0, 0));
    gestures.move(mouse(10, 0));
    gestures.cancel(mouse(10, 0));
    expect(calls).toEqual(['dragStart 0,0→10,0', 'drag 10,0', 'dragCancel']);
    expect(gestures.mode).toBe('idle');
  });

  describe('long press', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('fires for a finger held still, and a taken press then ends without a tap', () => {
      const { calls, gestures } = setup({ takesLongPress: true });
      gestures.down(touch(1, 10, 10));
      gestures.move(touch(1, 13, 12));
      vi.advanceTimersByTime(LONG_PRESS_MS - 1);
      expect(calls).toEqual([]);
      vi.advanceTimersByTime(1);
      gestures.up(touch(1, 13, 12));
      expect(calls).toEqual(['longPress 10,10']);
      expect(gestures.mode).toBe('idle');
    });

    it('never fires after the browser cancels the press', () => {
      const { calls, gestures } = setup({ takesLongPress: true });
      gestures.down(touch(1, 10, 10));
      gestures.cancel(touch(1, 10, 10));
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(LONG_PRESS_MS);
      expect(calls).toEqual([]);
    });

    it('leaves a press the handler does not take as a tap', () => {
      const { calls, gestures } = setup();
      gestures.down(touch(1, 10, 10));
      vi.advanceTimersByTime(LONG_PRESS_MS);
      gestures.up(touch(1, 10, 10));
      expect(calls).toEqual(['longPress 10,10', 'tap 10,10']);
    });

    it('gives the drag after a taken long press to dragStart, marked as such', () => {
      const { calls, gestures } = setup({ takesLongPress: true, toolDrags: true });
      gestures.down(touch(1, 0, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS);
      gestures.move(touch(1, 30, 0));
      gestures.up(touch(1, 30, 0));
      expect(calls).toEqual([
        'longPress 0,0',
        'dragStart 0,0→30,0 after long press',
        'drag 30,0',
        'dragEnd 30,0',
      ]);
    });

    it('pans after a taken long press when the drag is not taken', () => {
      const { calls, gestures } = setup({ takesLongPress: true });
      gestures.down(touch(1, 0, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS);
      gestures.move(touch(1, 30, 0));
      expect(calls).toEqual(['longPress 0,0', 'dragStart 0,0→30,0 after long press', 'pan 30,0']);
    });

    it('never fires once the finger moved before the delay: it pans', () => {
      const { calls, gestures } = setup({ takesLongPress: true });
      gestures.down(touch(1, 0, 0));
      gestures.move(touch(1, 20, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      gestures.move(touch(1, 25, 0));
      gestures.up(touch(1, 25, 0));
      expect(calls).toEqual(['dragStart 0,0→20,0', 'pan 20,0', 'pan 5,0']);
    });

    it('is cancelled by a second finger, which pinches', () => {
      const { calls, gestures } = setup({ takesLongPress: true });
      gestures.down(touch(1, 0, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS / 2);
      gestures.down(touch(2, 100, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      gestures.move(touch(2, 120, 0));
      expect(calls).toEqual(['pinch 0,100→0,120 0,0']);
      expect(gestures.mode).toBe('pinch');
    });

    it('turns into a pinch when a second finger lands after it', () => {
      const { calls, gestures } = setup({ takesLongPress: true, toolDrags: true });
      gestures.down(touch(1, 0, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS);
      gestures.down(touch(2, 100, 0));
      gestures.move(touch(2, 120, 0));
      expect(calls).toEqual(['longPress 0,0', 'pinch 0,100→0,120 0,0']);
    });

    it('never fires for a mouse, nor after the press ended', () => {
      const { calls, gestures } = setup({ takesLongPress: true });
      gestures.down(mouse(0, 0));
      vi.advanceTimersByTime(LONG_PRESS_MS);
      gestures.up(mouse(0, 0));
      gestures.down(touch(1, 50, 50));
      gestures.up(touch(1, 50, 50));
      vi.advanceTimersByTime(LONG_PRESS_MS);
      expect(calls).toEqual(['tap 0,0', 'tap 50,50']);
    });
  });
});
