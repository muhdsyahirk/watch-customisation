// Hands. Each style is a set of outlines drawn pointing at 12 from the centre,
// then rotated to the time. Faceted styles (dauphine, alpha, leaf) have two
// halves that swap light and dark as the hand turns — like the real thing.

import { DEG, TAU, facing, rotateVec, lighten, darken, polar, inkFor } from '../util.js';
import { metalAt, lumeOf, dropShadow, noShadow, drawCentredTex, ringsTex } from '../materials.js';
import { subColour } from './dial.js';
import { fontCss, inPixels } from './textutil.js';

const P = (...polys) => {
  const p = new Path2D();
  for (const pts of polys) { pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); }
  return p;
};
const circle = (p, x, y, r, ccw = false) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU, ccw); return p; };
const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [-x, y])];

/**
 * Outline of one hand. L = length (mm), w = width unit (mm), kind = hour | minute.
 * Returns { body, lume, faces } where faces = [{ path, n }] for faceted styles.
 */
function shape(style, kind, L, w) {
  const H = kind === 'hour';
  const hub = H ? 1.05 * w : 0.85 * w;
  const out = { body: null, lume: null, faces: null };
  const withHub = (path) => circle(path, 0, 0, hub);

  switch (style) {
    case 'baton': {
      const hw = (H ? 0.6 : 0.45) * w;
      out.body = withHub(P([[-hw, 1.5 * w], [-hw * 0.92, -L], [hw * 0.92, -L], [hw, 1.5 * w]]));
      out.lume = P([[-hw * 0.5, -L * 0.3], [-hw * 0.46, -L + 0.45 * w], [hw * 0.46, -L + 0.45 * w], [hw * 0.5, -L * 0.3]]);
      break;
    }
    case 'pencil': {
      const hw = (H ? 0.62 : 0.46) * w, tip = 1.5 * w;
      out.body = withHub(P(mirror([[-hw, 1.4 * w], [-hw, -L + tip], [0, -L]])));
      out.lume = P(mirror([[-hw * 0.5, -L * 0.3], [-hw * 0.5, -L + tip], [0, -L + 0.55 * w]]));
      break;
    }
    case 'sword': {
      const hw = (H ? 1.0 : 0.82) * w;
      out.body = withHub(P(mirror([[-0.38 * w, 1.3 * w], [-hw, -L * 0.66], [0, -L]])));
      out.lume = P(mirror([[-0.2 * w, -L * 0.22], [-hw * 0.62, -L * 0.64], [0, -L + 0.85 * w]]));
      break;
    }
    case 'dauphine': {
      const hw = (H ? 1.05 : 0.88) * w, yb = -0.12 * L;
      const left = [[0, 1.4 * w], [-0.3 * w, 1.4 * w], [-hw, yb], [0, -L]];
      out.body = withHub(P(mirror(left.slice(1))));
      out.faces = [{ path: P(left), n: [-1, 0] }, { path: P(left.map(([x, y]) => [-x, y])), n: [1, 0] }];
      out.lume = P(mirror([[-0.12 * w, -L * 0.25], [-0.25 * w, -L * 0.5], [0, -L * 0.85]]));
      break;
    }
    case 'alpha': {
      const hw = (H ? 1.1 : 0.92) * w;
      const left = [[0, 1.3 * w], [-0.3 * w, 1.3 * w], [-0.42 * w, 0], [-hw, -L * 0.34], [0, -L]];
      out.body = withHub(P(mirror(left.slice(1))));
      out.faces = [{ path: P(left), n: [-1, 0] }, { path: P(left.map(([x, y]) => [-x, y])), n: [1, 0] }];
      out.lume = P(mirror([[-0.15 * w, -L * 0.25], [-0.35 * w, -L * 0.4], [0, -L * 0.82]]));
      break;
    }
    case 'leaf': {
      const hw = (H ? 1.05 : 0.85) * w;
      const half = (side) => { const p = new Path2D(); p.moveTo(0, 1.2 * w); p.bezierCurveTo(side * 0.35 * w, 0, side * hw * 1.3, -L * 0.42, 0, -L); p.closePath(); return p; };
      const body = new Path2D(); body.moveTo(0, 1.2 * w);
      body.bezierCurveTo(-0.35 * w, 0, -hw * 1.3, -L * 0.42, 0, -L);
      body.bezierCurveTo(hw * 1.3, -L * 0.42, 0.35 * w, 0, 0, 1.2 * w); body.closePath();
      out.body = withHub(body);
      out.faces = [{ path: half(-1), n: [-1, 0] }, { path: half(1), n: [1, 0] }];
      break;
    }
    case 'mercedes': {
      if (H) {
        const c = -L * 0.7, r = 1.75 * w, hw = 0.55 * w;
        const p = P([[-hw, 1.4 * w], [-hw, c + r * 0.6], [hw, c + r * 0.6], [hw, 1.4 * w]], mirror([[-0.6 * w, c - r * 0.9], [0, -L]]));
        circle(p, 0, c, r);
        out.body = withHub(p);
        const lume = new Path2D(), ri = r - 0.33 * w, spoke = 0.2 * w;
        for (const a of [0, 120, 240]) {
          const a0 = (a + 90) * DEG + spoke / ri, a1 = (a + 210) * DEG - spoke / ri;
          lume.moveTo(0, c); lume.arc(0, c, ri, a0, a1); lume.closePath();
        }
        lume.rect(-hw * 0.5, c + r + 0.2 * w, hw, -c - r - 0.2 * w - L * 0.18);
        out.lume = lume;
        out.mercedes = { c, ri, spoke };
      } else {
        const hw = 0.5 * w;
        out.body = withHub(P(mirror([[-hw, 1.5 * w], [-hw, -L * 0.88], [0, -L]])));
        out.lume = P(mirror([[-hw * 0.48, -L * 0.25], [-hw * 0.48, -L * 0.86], [0, -L + 0.7 * w]]));
      }
      break;
    }
    case 'syringe': {
      const bw = (H ? 0.65 : 0.55) * w, y0 = -L * 0.24, y1 = -L * 0.8;
      out.body = withHub(P(
        [[-0.22 * w, 1.4 * w], [-0.22 * w, y0], [0.22 * w, y0], [0.22 * w, 1.4 * w]],
        [[-bw, y0], [-bw, y1], [0, y1 - bw * 1.2], [bw, y1], [bw, y0]],
        mirror([[-0.13 * w, y1], [0, -L]]),
      ));
      out.lume = P([[-bw * 0.6, y0 - 0.3 * w], [-bw * 0.6, y1], [0, y1 - bw * 0.7], [bw * 0.6, y1], [bw * 0.6, y0 - 0.3 * w]]);
      break;
    }
    case 'snowflake': {
      if (H) {
        const hw = 0.5 * w, b = 1.35 * w, cy = -L * 0.66;
        out.body = withHub(P(
          [[-hw, 1.4 * w], [-hw, cy + b], [hw, cy + b], [hw, 1.4 * w]],
          [[-b, cy - b], [b, cy - b], [b, cy + b], [-b, cy + b]],
          mirror([[-0.55 * w, cy - b], [0, -L]]),
        ));
        out.lume = P([[-b + 0.3 * w, cy - b + 0.3 * w], [b - 0.3 * w, cy - b + 0.3 * w], [b - 0.3 * w, cy + b - 0.3 * w], [-b + 0.3 * w, cy + b - 0.3 * w]],
          [[-hw * 0.5, -L * 0.18], [hw * 0.5, -L * 0.18], [hw * 0.5, cy + b + 0.3 * w], [-hw * 0.5, cy + b + 0.3 * w]]);
      } else {
        const hw = 0.5 * w;
        out.body = withHub(P(mirror([[-hw, 1.5 * w], [-hw, -L + 1.6 * w], [0, -L]])));
        out.lume = P(mirror([[-hw * 0.5, -L * 0.22], [-hw * 0.5, -L + 1.6 * w], [0, -L + 0.6 * w]]));
      }
      break;
    }
    case 'cathedral': {
      const s = H ? 1 : 0.8;
      const half = [[-0.32 * w, 1.3 * w], [-0.32 * w, -L * 0.2], [-1.05 * w * s, -L * 0.33], [-1.25 * w * s, -L * 0.55], [-0.62 * w * s, -L * 0.7], [-0.9 * w * s, -L * 0.8], [0, -L]];
      out.body = withHub(P(mirror(half)));
      out.lume = P(
        mirror([[-0.18 * w, -L * 0.24], [-0.75 * w * s, -L * 0.36], [-0.85 * w * s, -L * 0.52], [0, -L * 0.62]]),
        mirror([[-0.25 * w * s, -L * 0.72], [-0.4 * w * s, -L * 0.8], [0, -L * 0.92]]),
      );
      break;
    }
    case 'breguet': {
      const c = -L * (H ? 0.7 : 0.8), r = (H ? 1.2 : 1.0) * w, ring = 0.3 * w;
      const p = P(mirror([[-0.24 * w, 1.6 * w], [-0.17 * w, c + r - 0.05 * w]]), mirror([[-0.2 * w, c - r + 0.05 * w], [0, -L]]));
      circle(p, 0, c, r);
      circle(p, 0, c, r - ring, true);
      out.body = withHub(p);
      out.lume = circle(new Path2D(), 0, c, r - ring - 0.05 * w);
      out.noLumeByDefault = true;
      break;
    }
    case 'broad-arrow': {
      if (H) {
        const y0 = -L * 0.58;
        out.body = withHub(P([[-0.35 * w, 1.4 * w], [-0.35 * w, y0], [0.35 * w, y0], [0.35 * w, 1.4 * w]], [[-1.75 * w, y0 + 0.4 * w], [0, -L], [1.75 * w, y0 + 0.4 * w], [0, y0 - 0.5 * w]]));
        out.lume = P([[-1.1 * w, y0 - 0.05 * w], [0, -L + 1.1 * w], [1.1 * w, y0 - 0.05 * w], [0, y0 - 0.75 * w]]);
      } else {
        const hw = 0.48 * w;
        out.body = withHub(P(mirror([[-hw, 1.5 * w], [-hw, -L + 1.2 * w], [0, -L]])));
        out.lume = P(mirror([[-hw * 0.5, -L * 0.25], [-hw * 0.5, -L + 1.2 * w], [0, -L + 0.45 * w]]));
      }
      break;
    }
    case 'plongeur': {
      if (H) {
        const hw = 0.55 * w;
        out.body = withHub(P(mirror([[-hw, 1.3 * w], [-hw, -L * 0.82 + 1.2 * w], [0, -L * 0.82]])));
        out.lume = P(mirror([[-hw * 0.5, -L * 0.25], [-hw * 0.5, -L * 0.82 + 1.2 * w], [0, -L * 0.82 + 0.5 * w]]));
      } else {
        const hw = 1.25 * w;
        out.body = withHub(P(mirror([[-0.5 * w, 1.4 * w], [-hw, -L * 0.18], [-hw, -L + 2.4 * w], [0, -L]])));
        out.lume = P(mirror([[-hw * 0.62, -L * 0.25], [-hw * 0.62, -L + 2.4 * w], [0, -L + 1.0 * w]]));
      }
      break;
    }
    case 'skeleton': {
      const hw = (H ? 1.05 : 0.85) * w;
      const outer = mirror([[-0.42 * w, 1.3 * w], [-hw, -L * 0.62], [0, -L]]);
      const inner = mirror([[-0.12 * w, -L * 0.12], [-hw * 0.6, -L * 0.6], [0, -L * 0.84]]).reverse();
      out.body = withHub(P(outer, inner));
      out.lume = P(mirror([[-hw * 0.3, -L * 0.84], [0, -L + 0.45 * w]]).concat([[0, -L * 0.82]]));
      break;
    }
    default: return shape('baton', kind, L, w);
  }
  return out;
}

const cache = new Map();
function getShape(style, kind, L, w) {
  const key = `${style}|${kind}|${L.toFixed(3)}|${w.toFixed(3)}`;
  let s = cache.get(key);
  if (!s) { s = shape(style, kind, L, w); cache.set(key, s); if (cache.size > 300) cache.clear(); }
  return s;
}

function secondsShape(style, L, w) {
  const key = `sec|${style}|${L.toFixed(3)}|${w.toFixed(3)}`;
  let s = cache.get(key);
  if (s) return s;
  const tail = L * 0.26;
  const body = P([[-0.16 * w, tail], [-0.11 * w, -L], [0.11 * w, -L], [0.16 * w, tail]]);
  let lume = null;
  if (style === 'lollipop') { const c = -L * 0.74; circle(body, 0, c, 0.82 * w); lume = circle(new Path2D(), 0, c, 0.58 * w); }
  if (style === 'arrow') { const y0 = -L * 0.8; body.addPath(P([[-0.75 * w, y0], [0, y0 - 1.9 * w], [0.75 * w, y0]])); lume = P([[-0.42 * w, y0 - 0.25 * w], [0, y0 - 1.35 * w], [0.42 * w, y0 - 0.25 * w]]); }
  if (style === 'paddle') { const y0 = -L * 0.62; body.addPath(P([[-0.55 * w, y0], [-0.55 * w, y0 - 2.4 * w], [0.55 * w, y0 - 2.4 * w], [0.55 * w, y0]])); lume = P([[-0.32 * w, y0 - 0.25 * w], [-0.32 * w, y0 - 2.15 * w], [0.32 * w, y0 - 2.15 * w], [0.32 * w, y0 - 0.25 * w]]); }
  // counterweight on the tail
  if (style === 'stick') circle(body, 0, tail * 0.78, 0.75 * w);
  else body.addPath(P([[-0.42 * w, tail * 0.45], [0.42 * w, tail * 0.45], [0.42 * w, tail], [-0.42 * w, tail]]));
  circle(body, 0, 0, 0.75 * w);
  s = { body, lume, tipFrom: -L * 0.86, L };
  cache.set(key, s);
  return s;
}

function gmtShape(L, w) {
  const key = `gmt|${L.toFixed(3)}|${w.toFixed(3)}`;
  let s = cache.get(key);
  if (s) return s;
  const y0 = -L + 2.3 * w;
  const body = P([[-0.2 * w, 1.0 * w], [-0.2 * w, y0], [0.2 * w, y0], [0.2 * w, 1.0 * w]], [[-1.15 * w, y0 + 0.2 * w], [0, -L], [1.15 * w, y0 + 0.2 * w]]);
  circle(body, 0, 0, 0.95 * w);
  s = { body, lume: P([[-0.62 * w, y0 - 0.1 * w], [0, -L + 0.75 * w], [0.62 * w, y0 - 0.1 * w]]) };
  cache.set(key, s);
  return s;
}

// ---------- painting a hand ----------
function handFill(ctx, h, metalOrPaint, rot, painted) {
  if (painted) {
    const gr = ctx.createLinearGradient(-1.5, 0, 1.5, 0);
    const [lx] = rotateVec([-1, 0], rot);
    gr.addColorStop(0, lighten(metalOrPaint, lx < 0 ? 0.12 : 0));
    gr.addColorStop(1, darken(metalOrPaint, lx < 0 ? 0.1 : 0.2));
    return gr;
  }
  // A polished hand is slightly rounded: one edge catches the light, the other doesn't.
  const tL = facing(...rotateVec([-1, -0.25], rot)), tR = facing(...rotateVec([1, -0.25], rot));
  const gr = ctx.createLinearGradient(-1.2, 0, 1.2, 0);
  gr.addColorStop(0, metalAt(metalOrPaint, 0.2 + tL * 0.8));
  gr.addColorStop(0.5, metalAt(metalOrPaint, 0.55 + (tL + tR) * 0.2));
  gr.addColorStop(1, metalAt(metalOrPaint, 0.15 + tR * 0.8));
  return gr;
}

function paintHand(ctx, rc, sh, rot, look, height, lume, x = 0, y = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot * DEG);
  if (rc.lumePass) {
    if (sh.lume && look.lume) {
      ctx.fillStyle = lume.glow; ctx.shadowColor = lume.glow; ctx.shadowBlur = 0.9 * rc.s;
      ctx.fill(sh.lume);
    }
    ctx.restore();
    return;
  }
  ctx.save();
  dropShadow(ctx, rc, height, 0.5, 1.2);
  ctx.fillStyle = look.painted ? look.paint : metalAt(look.metal, 0.5);
  ctx.fill(sh.body, 'nonzero');
  ctx.restore();
  ctx.fillStyle = handFill(ctx, sh, look.painted ? look.paint : look.metal, rot, look.painted);
  ctx.fill(sh.body, 'nonzero');
  if (sh.faces && !look.painted) {
    for (const f of sh.faces) {
      const t = facing(...rotateVec(f.n, rot));
      ctx.fillStyle = metalAt(look.metal, 0.08 + t * 0.92);
      ctx.fill(f.path);
    }
  }
  if (sh.lume && look.lume) {
    ctx.fillStyle = lume.day;
    ctx.fill(sh.lume);
    ctx.save(); ctx.clip(sh.lume);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 0.12; ctx.stroke(sh.lume);
    ctx.restore();
  }
  if (sh.mercedes && look.lume) {
    // the three spokes of the Mercedes cut-out stay metal
    ctx.strokeStyle = look.painted ? look.paint : metalAt(look.metal, 0.6);
    ctx.lineWidth = sh.mercedes.spoke * 2;
    for (const a of [0, 120, 240]) {
      ctx.beginPath(); ctx.moveTo(0, sh.mercedes.c);
      const [px, py] = [Math.cos((a + 90) * DEG) * sh.mercedes.ri, Math.sin((a + 90) * DEG) * sh.mercedes.ri];
      ctx.lineTo(px, sh.mercedes.c + py); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.04;
  ctx.stroke(sh.body);
  ctx.restore();
}

/** Hand looks for the main hands. */
function looks(d) {
  const H = d.hands;
  const painted = H.finish === 'painted';
  const lumeOn = H.lume;
  return {
    main: { painted, paint: H.paint, metal: H.metal, lume: lumeOn },
    seconds: { painted: true, paint: H.secondsColor || H.paint, metal: H.metal, lume: lumeOn },
    gmt: { painted: true, paint: H.gmtColor, metal: H.metal, lume: lumeOn },
  };
}

/** Small hands inside subdials (running seconds, chrono counters, power reserve). */
export function drawSubHands(ctx, rc, d, g, env, t, subs) {
  const lk = looks(d), lume = lumeOf(d);
  for (const s of subs) {
    if (s.kind === 'seconds' && s.small && s.style === 'disc') { secondsDisc(ctx, rc, d, g, s, t.sec); continue; }
    if (s.kind === 'power' && s.style === 'linear') { powerBar(ctx, rc, d, g, s, t.power); continue; }
    let angle = null;
    if (s.kind === 'seconds') angle = t.sec * 6;
    else if (s.kind === 'minutes30') angle = t.chronoMin * 12;
    else if (s.kind === 'hours12') angle = t.chronoHr * 30;
    else if (s.kind === 'power') angle = -60 + 120 * t.power;
    if (angle == null) continue;
    const L = s.r * 0.82, w = g.u * 0.7;
    const key = `sub|${L.toFixed(3)}|${w.toFixed(3)}`;
    let sh = cache.get(key);
    if (!sh) {
      const body = P([[-0.2 * w, L * 0.22], [-0.16 * w, -L + 0.9 * w], [0, -L], [0.16 * w, -L + 0.9 * w], [0.2 * w, L * 0.22]]);
      circle(body, 0, 0, 0.6 * w);
      sh = { body, lume: null };
      cache.set(key, sh);
    }
    const look = s.kind === 'seconds' || s.kind === 'power' ? lk.main : lk.seconds;
    paintHand(ctx, rc, sh, angle, { ...look, lume: false }, 0.3, lume, s.x, s.y);
    if (!rc.lumePass) {
      ctx.fillStyle = metalAt(d.hands.metal, 0.75);
      ctx.beginPath(); ctx.arc(s.x, s.y, 0.32 * w, 0, TAU); ctx.fill();
    }
  }
}

/** Small seconds on a disc that turns under a fixed red pointer. */
function secondsDisc(ctx, rc, d, g, s, sec) {
  if (rc.lumePass) return;
  const u = g.u, r = s.r * 0.97, col = subColour(d), ink = inkFor(col);
  ctx.save();
  ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.clip();
  ctx.fillStyle = col; ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
  drawCentredTex(ctx, rc, ringsTex(), r, 1.2, s.x, s.y);
  ctx.translate(s.x, s.y);
  ctx.rotate(-sec * 6 * DEG);
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'butt';
  for (let k = 0; k < 60; k++) {
    const [x0, y0] = polar(r - 0.2 * u, k * 6), [x1, y1] = polar(r - 0.2 * u - (k % 5 ? 0.4 : 0.75) * u, k * 6);
    ctx.lineWidth = (k % 5 ? 0.05 : 0.12) * u;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  for (let n = 10; n <= 60; n += 10) {
    const [x, y] = polar(r - 1.75 * u, n * 6);
    ctx.save(); ctx.translate(x, y); ctx.rotate(n * 6 * DEG);
    inPixels(ctx, rc, 0, 0, 0, (px) => {
      ctx.font = fontCss('Barlow Condensed', 0.95 * u * px, 600);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n % 60 || 60), 0, 0);
    });
    ctx.restore();
  }
  ctx.restore();
  // the disc sits under the dial: a shadow from the opening's edge
  const sh = ctx.createRadialGradient(s.x, s.y, r * 0.7, s.x, s.y, r);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fill();
  // fixed pointer at the top of the opening
  ctx.save();
  dropShadow(ctx, rc, 0.15, 0.4);
  ctx.fillStyle = '#c8382f';
  const ty = s.y - r + 0.05 * u;
  ctx.beginPath(); ctx.moveTo(s.x - 0.45 * u, ty - 0.2 * u); ctx.lineTo(s.x + 0.45 * u, ty - 0.2 * u); ctx.lineTo(s.x, ty + 0.75 * u); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** The filled bar of a linear power reserve. */
function powerBar(ctx, rc, d, g, s, power) {
  if (rc.lumePass) return;
  const x0 = s.x - s.len / 2, y0 = s.y - s.hgt / 2, inset = s.hgt * 0.18;
  const w = (s.len - 2 * inset) * power, h = s.hgt - 2 * inset;
  const gr = ctx.createLinearGradient(0, y0 + inset, 0, y0 + inset + h);
  gr.addColorStop(0, metalAt(d.hands.metal || 'steel', 0.95)); gr.addColorStop(0.5, metalAt(d.hands.metal || 'steel', 0.6)); gr.addColorStop(1, metalAt(d.hands.metal || 'steel', 0.3));
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.roundRect(x0 + inset, y0 + inset, w, h, h / 2); ctx.fill();
  ctx.fillStyle = '#c8382f';
  ctx.beginPath(); ctx.roundRect(x0 + inset, y0 + inset, Math.min(w, h * 1.6), h, h / 2); ctx.fill();
}

/** The main hands, from the bottom one up: GMT, hour, minute, seconds, then the cap. */
export function drawMainHands(ctx, rc, d, g, env, t, subs) {
  const lk = looks(d), lume = lumeOf(d), w = g.u, rd = g.dialR;
  const style = d.hands.style;
  if (d.comp.gmt) {
    const gs = gmtShape(rd * 0.86, w);
    paintHand(ctx, rc, gs, t.gmt, lk.gmt, 0.45, lume);
  }
  const hourL = rd * (style === 'plongeur' ? 0.5 : 0.6);
  const minL = Math.min(rd * 0.9, g.dial.min - g.trackW * 0.4);
  const hs = getShape(style, 'hour', hourL, w);
  const ms = getShape(style, 'minute', minL, w);
  const handLume = { ...lk.main, lume: lk.main.lume && !(hs.noLumeByDefault && d.hands.lume === 'auto') };
  paintHand(ctx, rc, hs, t.hour, handLume, 0.6, lume);
  paintHand(ctx, rc, ms, t.min, style === 'plongeur' && !lk.main.painted ? { ...handLume, painted: true, paint: '#e0782e' } : handLume, 0.8, lume);

  const hasSmallSeconds = subs.some((s) => s.kind === 'seconds');
  const chrono = d.comp.chrono !== 'none';
  if (!hasSmallSeconds || chrono) {
    const secL = Math.min(rd * 0.96, g.dial.min - 0.3 * w);
    const ss = secondsShape(d.hands.seconds, secL, w);
    const angle = chrono ? t.chronoSec * 6 : t.sec * 6;
    paintHand(ctx, rc, ss, angle, lk.seconds, 1.0, lume);
    if (!rc.lumePass && d.hands.secondsTip) {
      ctx.save(); ctx.rotate(angle * DEG);
      ctx.fillStyle = d.hands.secondsTip;
      ctx.fillRect(-0.13 * w, -ss.L, 0.26 * w, ss.L - ss.L * 0.78);
      ctx.restore();
    }
  }
  if (rc.lumePass) return;
  // centre cap
  const capR = 0.55 * w;
  const cap = ctx.createRadialGradient(-capR * 0.4, -capR * 0.5, capR * 0.05, 0, 0, capR);
  const capMetal = d.hands.metal;
  if (lk.seconds.painted && (!hasSmallSeconds || chrono)) {
    cap.addColorStop(0, lighten(lk.seconds.paint, 0.5)); cap.addColorStop(1, darken(lk.seconds.paint, 0.3));
  } else {
    cap.addColorStop(0, metalAt(capMetal, 1)); cap.addColorStop(1, metalAt(capMetal, 0.25));
  }
  ctx.fillStyle = cap;
  ctx.beginPath(); ctx.arc(0, 0, capR, 0, TAU); ctx.fill();
}

/** A static set of hands for tray thumbnails. */
export function handShapeFor(style, kind, L, w) { return getShape(style, kind, L, w); }
