import type { Pt } from '@el-karta/core';

let at: Pt | null = null;

/** Set by the pointer dispatch: where a mouse or pen is over the canvas, null otherwise. */
export const setMouseWorld = (p: Pt | null) => {
  at = p;
};

/** The mouse's plan position while it is over the canvas, for shortcuts that act "at the pointer". */
export const mouseWorld = (): Pt | null => at;
