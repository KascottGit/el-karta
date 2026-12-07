import type { Pt } from '@el-karta/core';
import type Konva from 'konva';
import { memo, useMemo } from 'react';
import { Shape } from 'react-konva';
import {
  HANDLE_GLYPH,
  HANDLE_LABEL,
  HANDLE_LOOK,
  HANDLE_SIZE,
  type HandleGlyph as Glyph,
} from '@/ui/theme/handles';
import { HIT_FILL, type CanvasColors } from '@/ui/theme/tokens';
import { glyphColours, glyphHit, type HandleSpot, type HandleState } from './handle-layout';
import { ScreenLabel } from './screen-label';

const ARROW_HEAD = 13;
const SHAFT = 3.5;
const OUTLINE = 2.5;

/** The glyph's outline in pixels, pointing along +x; an arrow starts at 0, the rest are centred. */
function glyphPath(context: Konva.Context, glyph: Glyph) {
  const { length: l, width: w } = HANDLE_GLYPH[glyph];
  context.beginPath();
  switch (glyph) {
    case 'arrow':
      context.moveTo(0, -SHAFT);
      context.lineTo(l - ARROW_HEAD, -SHAFT);
      context.lineTo(l - ARROW_HEAD, -w / 2);
      context.lineTo(l, 0);
      context.lineTo(l - ARROW_HEAD, w / 2);
      context.lineTo(l - ARROW_HEAD, SHAFT);
      context.lineTo(0, SHAFT);
      break;
    case 'double-arrow': {
      const h = l / 2;
      context.moveTo(-h, 0);
      context.lineTo(-h + ARROW_HEAD, -w / 2);
      context.lineTo(-h + ARROW_HEAD, -SHAFT);
      context.lineTo(h - ARROW_HEAD, -SHAFT);
      context.lineTo(h - ARROW_HEAD, -w / 2);
      context.lineTo(h, 0);
      context.lineTo(h - ARROW_HEAD, w / 2);
      context.lineTo(h - ARROW_HEAD, SHAFT);
      context.lineTo(-h + ARROW_HEAD, SHAFT);
      context.lineTo(-h + ARROW_HEAD, w / 2);
      break;
    }
    case 'bar':
      // Lies across its direction: `width` deep along it, `length` along the face.
      context.roundRect(-w / 2, -l / 2, w, l, 3);
      break;
    case 'tab':
      context.roundRect(-w / 2, -l / 2, w, l, 5);
      break;
    case 'dot':
    case 'ring':
      context.arc(0, 0, w / 2, 0, 2 * Math.PI);
      break;
  }
  context.closePath();
}

function paint(context: Konva.Context, style: 'fillStyle' | 'strokeStyle', colour: string) {
  context.setAttr(style, colour);
  if (style === 'fillStyle') context.fill();
  else context.stroke();
}

/** Draws a glyph in pixels: the halo, the fill, then an outline where the look has its own. */
function drawGlyph(
  context: Konva.Context,
  glyph: Glyph,
  colours: { fill: string; stroke: string; halo: string },
) {
  context.setAttr('lineJoin', 'round');
  glyphPath(context, glyph);
  context.setAttr('lineWidth', 2 * HANDLE_SIZE.halo + (colours.stroke === colours.halo ? 0 : 2));
  paint(context, 'strokeStyle', colours.halo);
  paint(context, 'fillStyle', colours.fill);
  if (glyph === 'ring') {
    const r = HANDLE_GLYPH.ring.width / 2;
    context.beginPath();
    context.arc(0, 0, r - OUTLINE / 2, 0, 2 * Math.PI);
    context.setAttr('lineWidth', OUTLINE + 0.5);
    paint(context, 'strokeStyle', colours.stroke);
    context.beginPath();
    context.arc(0, 0, r / 2.2, 0, 2 * Math.PI);
    paint(context, 'fillStyle', colours.stroke);
  } else if (glyph === 'tab') {
    // An up arrow in the tab.
    context.beginPath();
    context.moveTo(-5, 3);
    context.lineTo(0, -3);
    context.lineTo(5, 3);
    context.setAttr('lineWidth', OUTLINE);
    context.setAttr('lineCap', 'round');
    paint(context, 'strokeStyle', colours.halo);
  } else if (colours.stroke !== colours.halo) {
    context.setAttr('lineWidth', OUTLINE);
    paint(context, 'strokeStyle', colours.stroke);
  }
}

/** The capsule a glyph is hit in, in pixels, in the same frame as `glyphPath`. */
function hitPath(context: Konva.Context, spot: HandleSpot) {
  const glyph = HANDLE_LOOK[spot.action].glyph;
  const { along, radius, axis } = glyphHit(spot.action);
  const centre = glyph === 'arrow' ? HANDLE_GLYPH.arrow.length / 2 : 0;
  context.beginPath();
  if (axis === 'across') context.rotate(Math.PI / 2);
  context.arc(centre + along, 0, radius, -Math.PI / 2, Math.PI / 2);
  context.arc(centre - along, 0, radius, Math.PI / 2, (3 * Math.PI) / 2);
  context.closePath();
}

/**
 * A handle drawn from the spec (`ui/theme/handles.ts`) at a constant size on screen: the glyph of
 * its action pointing along `spot.dir`, with the halo, larger while pressed and faded while
 * another handle of the item is dragged. Spread `hit` (`handle(...)` or `nodeProps(...)`) to make
 * it draggable; its hit area is the capsule from `glyphHit`, which a fingertip reaches from
 * `TOUCH_RADIUS` further out. Without `hit` it does not listen.
 */
export const HandleGlyph = memo(function HandleGlyph({
  spot,
  colors,
  state = 'idle',
  hit,
}: {
  spot: HandleSpot;
  colors: CanvasColors;
  state?: HandleState;
  hit?: { name: string } | undefined;
}) {
  const glyph = HANDLE_LOOK[spot.action].glyph;
  const angle = glyph === 'tab' ? 0 : Math.atan2(spot.dir.y, spot.dir.x);
  const colours = glyphColours(spot.action, colors, state);
  const { fill, stroke, halo } = colours;
  const sceneFunc = useMemo(
    () => (context: Konva.Context, shape: Konva.Shape) => {
      const scale = shape.getAbsoluteScale().x;
      context.scale(1 / scale, 1 / scale);
      context.rotate(angle);
      if (state === 'pressed') context.scale(HANDLE_SIZE.pressedScale, HANDLE_SIZE.pressedScale);
      drawGlyph(context, glyph, { fill, stroke, halo });
    },
    [angle, state, glyph, fill, stroke, halo],
  );
  const hitFunc = useMemo(
    () => (context: Konva.Context, shape: Konva.Shape) => {
      const scale = shape.getAbsoluteScale().x;
      context.scale(1 / scale, 1 / scale);
      context.rotate(angle);
      hitPath(context, spot);
      context.fillShape(shape);
    },
    [angle, spot],
  );
  return (
    <Shape
      {...hit}
      x={spot.at.x}
      y={spot.at.y}
      sceneFunc={sceneFunc}
      hitFunc={hitFunc}
      fill={HIT_FILL}
      opacity={state === 'faded' ? HANDLE_SIZE.fadedOpacity : 1}
      listening={hit !== undefined}
      perfectDrawEnabled={false}
    />
  );
});

/** The Konva name of the measurement and snap labels (e2e tests read their `text`). */
export const HANDLE_LABEL_NODE = 'handle-label';

/**
 * The live measurement next to a dragged handle, and under it what the drag snapped to: pills of
 * constant screen size placed `HANDLE_LABEL.gap` pixels beyond `at` in the direction `dir`
 * (the handle's outer end and where it points).
 */
export function HandleLabel({
  at,
  dir,
  text,
  snap,
  colors,
}: {
  at: Pt;
  dir: Pt;
  text: string;
  snap?: string | null | undefined;
  colors: CanvasColors;
}) {
  const sideways = Math.abs(dir.x) >= Math.abs(dir.y);
  const gap = HANDLE_LABEL.gap;
  const line = HANDLE_LABEL.fontSize + 12;
  const up = !sideways && dir.y < 0;
  // The snap label goes under the measurement, so a stack above the handle starts a line higher.
  const top = sideways ? 0 : up ? -gap - line / 2 - (snap ? line : 0) : gap + line / 2;
  const common = {
    at,
    maxWidth: 0,
    minWidthPx: 200,
    align: sideways ? (dir.x >= 0 ? 'left' : 'right') : 'center',
    offsetXPx: sideways ? Math.sign(dir.x || 1) * gap : 0,
    fill: HANDLE_LABEL.text(colors),
    name: HANDLE_LABEL_NODE,
  } as const;
  return (
    <>
      <ScreenLabel
        {...common}
        text={text}
        offsetYPx={top}
        fontSize={HANDLE_LABEL.fontSize}
        background={HANDLE_LABEL.fill(colors)}
      />
      {snap && (
        <ScreenLabel
          {...common}
          text={snap}
          offsetYPx={top + line}
          fontSize={HANDLE_LABEL.snapFontSize}
          background={HANDLE_LABEL.snapFill(colors)}
        />
      )}
    </>
  );
}
