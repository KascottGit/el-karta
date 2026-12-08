import { useMemo } from 'react';
import { useResolvedTheme, type ThemeName } from './theme-store';

interface Pair {
  light: string;
  dark: string;
}
const pair = (light: string, dark: string): Pair => ({ light, dark });

/**
 * Every colour the 2D canvas (Konva) and the 3D view (three.js) draw with, by meaning, in both
 * themes. They draw outside CSS, so they cannot use the theme variables; nothing else in
 * `features/` may hold a colour literal (ADR 0012). Light values are the colours used before M9e.
 */
export const colorTokens = {
  canvas: {
    background: pair('#ffffff', '#111113'),
    label: pair('#475569', '#a1a1aa'),
    /** Halo behind handles and labels so they read on any plan. */
    halo: pair('#ffffff', '#0a0a0a'),
    noticeBackground: pair('rgba(255, 255, 255, 0.95)', 'rgba(23, 23, 23, 0.95)'),
    /** The dev-only test handle (`?test-handle`). */
    devHandle: pair('#f97316', '#fb923c'),
  },
  selection: {
    stroke: pair('#2563eb', '#60a5fa'),
    fill: pair('#dbeafe', '#172554'),
    translucent: pair('rgba(37, 99, 235, 0.35)', 'rgba(96, 165, 250, 0.4)'),
    area: pair('rgba(37, 99, 235, 0.16)', 'rgba(96, 165, 250, 0.2)'),
    draftFill: pair('rgba(37, 99, 235, 0.08)', 'rgba(96, 165, 250, 0.12)'),
    /** The selection box while it is dragged; its outline is `stroke`. */
    box: pair('rgba(37, 99, 235, 0.1)', 'rgba(96, 165, 250, 0.14)'),
  },
  snap: pair('#db2777', '#f472b6'),
  issue: {
    error: pair('#dc2626', '#f87171'),
    warning: pair('#f59e0b', '#fbbf24'),
    info: pair('#0284c7', '#38bdf8'),
  },
  suggestion: {
    high: pair('#7c3aed', '#a78bfa'),
    medium: pair('#a855f7', '#c084fc'),
    low: pair('#d946ef', '#e879f9'),
  },
  wall: {
    fill: pair('#334155', '#cbd5e1'),
  },
  area: {
    room: pair('rgba(148, 163, 184, 0.12)', 'rgba(148, 163, 184, 0.10)'),
    roomStroke: pair('#cbd5e1', '#3f3f46'),
    zone: pair('rgba(16, 185, 129, 0.10)', 'rgba(52, 211, 153, 0.12)'),
    zoneStroke: pair('#10b981', '#34d399'),
  },
  grid: {
    line: pair('#94a3b8', '#52525b'),
    label: pair('#334155', '#d4d4d8'),
    bubble: pair('#ffffff', '#18181b'),
  },
  background: {
    /** The scale measurement's line, ends and label. */
    measure: pair('#ea580c', '#fb923c'),
    /** See-through, so the plan under a measurement end stays visible while placing it. */
    measureEnd: pair('rgba(255, 255, 255, 0.3)', 'rgba(24, 24, 27, 0.3)'),
    /** Drawn over the plan image at `1 - brightness` to dim it in dark mode (never inverted). */
    dim: pair('#000000', '#000000'),
  },
  handle: {
    move: pair('#2563eb', '#60a5fa'),
    resize: pair('#ffffff', '#18181b'),
    thickness: pair('#b45309', '#f59e0b'),
    height: pair('#15803d', '#4ade80'),
    outline: pair('#2563eb', '#60a5fa'),
  },
  device: {
    fallback: pair('#64748b', '#94a3b8'),
    power: pair('#ea580c', '#fb923c'),
    furnishing: pair('#a16207', '#ca8a04'),
    mainPanel: pair('#b91c1c', '#f87171'),
    subPanel: pair('#dc2626', '#fca5a5'),
    outlet: pair('#ea580c', '#fb923c'),
    switch: pair('#0891b2', '#22d3ee'),
    ceilingLight: pair('#ca8a04', '#facc15'),
    wallLight: pair('#d97706', '#fbbf24'),
    outlet3phase: pair('#9a3412', '#fed7aa'),
    emergencyLight: pair('#16a34a', '#4ade80'),
    junctionBox: pair('#7c3aed', '#a78bfa'),
    equipment: pair('#db2777', '#f472b6'),
    /** The ring around devices connected to the connect tool's source. */
    member: pair('#65a30d', '#a3e635'),
    markerStroke: pair('#ffffff', '#0a0a0a'),
  },
  /** Rings around what the focused device is joined to (`features/linked/`). */
  link: {
    path: pair('#c026d3', '#e879f9'),
    circuit: pair('#65a30d', '#a3e635'),
    control: pair('#0891b2', '#22d3ee'),
  },
  /** Aligning floors: the floor being placed and its reference floor (the 2D underlay, 3D tint). */
  align: {
    floor: pair('#0d9488', '#2dd4bf'),
    reference: pair('#7c3aed', '#a78bfa'),
  },
  scene: {
    background: pair('#f1f5f9', '#111113'),
    wall: pair('#f8fafc', '#a1a1aa'),
    slab: pair('#cbd5e1', '#3f3f46'),
    door: pair('#b08968', '#8b6b4f'),
    glass: pair('#7dd3fc', '#38bdf8'),
    device: pair('#ffffff', '#e4e4e7'),
    skyLight: pair('#ffffff', '#ffffff'),
    groundLight: pair('#94a3b8', '#27272a'),
  },
} as const;

/**
 * The fill of hit-only shapes. Konva draws them in their own hit colour, never on screen, but a
 * shape needs some fill to be hit at all.
 */
export const HIT_FILL = '#000000';

/** `#rrggbb` with an alpha, for translucent fills. */
export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${String((n >> 16) & 255)}, ${String((n >> 8) & 255)}, ${String(n & 255)}, ${String(alpha)})`;
}

type Resolve<T> = T extends Pair ? string : { readonly [K in keyof T]: Resolve<T[K]> };
export type CanvasColors = Resolve<typeof colorTokens>;

const isPair = (v: unknown): v is Pair =>
  typeof v === 'object' && v !== null && 'light' in v && 'dark' in v;

function resolve(node: unknown, theme: ThemeName): unknown {
  if (isPair(node)) return node[theme];
  return Object.fromEntries(
    Object.entries(node as Record<string, unknown>).map(([k, v]) => [k, resolve(v, theme)]),
  );
}

const resolved: Readonly<Record<ThemeName, CanvasColors>> = {
  light: resolve(colorTokens, 'light') as CanvasColors,
  dark: resolve(colorTokens, 'dark') as CanvasColors,
};

export const canvasColorsFor = (theme: ThemeName): CanvasColors => resolved[theme];

/** The canvas and 3D colours for the theme in effect; a theme change re-renders the caller. */
export function useCanvasColors(): CanvasColors {
  const theme = useResolvedTheme();
  return useMemo(() => canvasColorsFor(theme), [theme]);
}
