import type { Pt } from '@el-karta/core';
import { editorStore } from '../editor-store';
import { screenToWorld } from './viewport';

let screen: Pt | null = null;

/** Set by the pointer dispatch: where a mouse or pen is over the canvas, in pixels; null otherwise. */
export const setMouseScreen = (p: Pt | null) => {
  screen = p;
};

/**
 * The mouse's plan position while it is over the canvas, for shortcuts that act "at the pointer".
 * Kept in pixels and converted when read, so a pan or zoom under a still mouse is followed.
 */
export const mouseWorld = (): Pt | null =>
  screen && screenToWorld(editorStore.getState().viewport, screen);
