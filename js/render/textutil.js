// Text drawing helpers. Canvas text is set in screen pixels here (not millimetres)
// so letters stay crisp at every zoom level.

import { DEG } from '../util.js';

export const fontCss = (family, px, weight = 400, italic = false) =>
  `${italic ? 'italic ' : ''}${weight} ${Math.max(0.5, px).toFixed(2)}px "${family}", sans-serif`;

/**
 * Run fn in a frame centred at (x, y) mm, rotated, where 1 unit = 1 screen pixel.
 * fn receives px = how many pixels one millimetre is.
 */
export function inPixels(ctx, rc, x, y, rotDeg, fn) {
  ctx.save();
  ctx.translate(x, y);
  if (rotDeg) ctx.rotate(rotDeg * DEG);
  ctx.scale(1 / rc.s, 1 / rc.s);
  fn(rc.s);
  ctx.restore();
}

/** Text width in mm for a given font size in mm. */
export function measureMm(ctx, rc, text, family, sizeMm, weight = 400, italic = false, spacingEm = 0) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = fontCss(family, 100, weight, italic);
  const w = ctx.measureText(text).width / 100;
  ctx.restore();
  return (w + spacingEm * Math.max(0, text.length - 1)) * sizeMm;
}

/** Circular-arc text: characters follow a circle of radius `arc` mm (negative = curves the other way). */
export function arcLayout(ctx, text, sizePx, spacingPx, arcPx) {
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacingPx * Math.max(0, text.length - 1);
  const r = Math.abs(arcPx), sign = Math.sign(arcPx);
  const out = [];
  let pos = -total / 2;
  [...text].forEach((ch, i) => {
    const mid = pos + widths[i] / 2;
    const a = mid / r; // radians along the arc
    // top arc (sign > 0): centre below the text. Bottom arc: centre above.
    const x = r * Math.sin(a);
    const y = sign > 0 ? r - r * Math.cos(a) : -(r - r * Math.cos(a));
    out.push({ ch, x, y, rot: sign > 0 ? a : -a });
    pos += widths[i] + spacingPx;
  });
  return { chars: out, total };
}
