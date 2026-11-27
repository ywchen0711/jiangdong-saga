// The AI-painted art (tools/ai_art.py, from Longmen Tactics and the Character Gallery): a painted portrait and a
// painted figure in front, side and back views for the generals who have them. Everyone else keeps the paper doll.
// Paintings are drawn smoothed, shrunk once to the real screen pixels they cover and cached, so they stay sharp.
// The side view faces left, as painted: the battle rows of the paper doll face left too, and walking right mirrors it.
import { AI_POR, AI_MAP, AI_TOP } from './ai_art.js?v=c2665f94';
import { GENERALS, GEN_LIST } from './generals.js?v=13';

const CW = 160, CH = 180; // a cell of the figure strip; the feet stand on its bottom row
const imgs = new Map();
function load(src) {
  let a = imgs.get(src);
  if (!a) {
    a = { im: null };
    imgs.set(src, a);
    if (typeof Image !== 'undefined') { const im = new Image(); im.onload = () => { a.im = im; }; im.src = src; }
  }
  return a.im;
}
export const hasPor = (id) => !!(id && AI_POR[id]);
export const hasFigure = (id) => !!(id && AI_MAP[id]);
// the painted portrait (240 x 280), or null while it loads or when there is none
export const porImg = (id) => (hasPor(id) ? load(`assets/ai/por/${id}.webp?v=${AI_POR[id]}`) : null);
const strip = (id) => (hasFigure(id) ? load(`assets/ai/map/${id}.webp?v=${AI_MAP[id]}`) : null);
export const figureReady = (id) => !!strip(id);
// generals stand on maps as NPCs with their own look object: which general a look belongs to
const LOOK_ID = new Map(GEN_LIST.map((g) => [g.look, g.id]));
export const idOfLook = (look) => LOOK_ID.get(look) || null;
// the top row of the figure in a view: a view with a long weapon held out was shrunk to fit the cell's width,
// so each view is scaled by its own height and all three stand equally tall
const topOf = (id, view) => (AI_TOP[id] || [4, 4, 4])[view];
const scaleOf = (id, view, h) => (h * figScale(id)) / (CH - 1 - topOf(id, view));
// a rider shows the figure down to the hips: the share of the picture above them
const HIPS = 0.62;
const riderPart = (id, view) => { const t = topOf(id, view); return (t + (CH - 1 - t) * HIPS) / CH; };
// children are painted the same height as grown-ups; they stand a head shorter
const KID = 0.8;
export const figScale = (id) => (GENERALS[id] && GENERALS[id].look.b === 'child' ? KID : 1);

// one view (0 front, 1 side, 2 back), the top `part` of it, shrunk to dw x dh real pixels by halving steps
// (one big smoothed step would alias), optionally washed with a colour
const scaled = new Map();
function shrunk(id, view, part, dw, dh, tint) {
  const key = `${id}|${view}|${part}|${dw}|${dh}|${tint || ''}`;
  let c = scaled.get(key);
  if (c) return c;
  const im = strip(id); if (!im) return null;
  const sh = Math.round(CH * part);
  c = document.createElement('canvas'); c.width = CW; c.height = sh;
  c.getContext('2d').drawImage(im, view * CW, 0, CW, sh, 0, 0, CW, sh);
  while (c.width / 2 >= dw * 1.1 && c.height / 2 >= dh * 1.1) {
    const n = document.createElement('canvas'); n.width = Math.round(c.width / 2); n.height = Math.round(c.height / 2);
    const g = n.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  const out = document.createElement('canvas'); out.width = dw; out.height = dh;
  const g = out.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, dw, dh);
  if (tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, dw, dh); }
  scaled.set(key, out);
  if (scaled.size > 400) scaled.delete(scaled.keys().next().value);
  return out;
}
// Draws a general's painted figure with the feet at (cx, feet), `h` units tall (the painted figure's own height;
// children come out shorter). o: view (0 front, 1 side facing left, 2 back), mirror, part (the top share of the
// picture only, for a rider), tint. Returns false when there is no painting or it is still loading.
export function drawFigure(g, id, cx, feet, h, o = {}) {
  if (!figureReady(id)) return false;
  const view = o.view || 0, part = o.part || 1, s = scaleOf(id, view, h);
  const w = CW * s, hh = CH * part * s, t = g.getTransform(), k = Math.hypot(t.a, t.b) || 1, ky = Math.hypot(t.c, t.d) || 1;
  const c = shrunk(id, view, part, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(hh * ky)), o.tint);
  if (!c) return false;
  const smooth = g.imageSmoothingEnabled, q = g.imageSmoothingQuality;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const top = feet - (CH - 1) * s;
  if (o.mirror) { g.save(); g.translate(cx, 0); g.scale(-1, 1); g.drawImage(c, -w / 2, top, w, hh); g.restore(); }
  else g.drawImage(c, cx - w / 2, top, w, hh);
  g.imageSmoothingEnabled = smooth; g.imageSmoothingQuality = q;
  return true;
}
// on horseback: the figure down to the hips, the hips at (cx, saddle)
export function drawRider(g, id, cx, saddle, h, o = {}) {
  const view = o.view || 0, part = riderPart(id, view), s = scaleOf(id, view, h);
  return drawFigure(g, id, cx, saddle - part * CH * s + (CH - 1) * s, h, { ...o, part });
}
// walking on a map: dir u/d/l/r, a bob and a little sway in step
export function drawWalker(g, id, cx, feet, h, dir, moving, at) {
  if (!figureReady(id)) return false;
  const view = dir === 'd' ? 0 : dir === 'u' ? 2 : 1, step = moving ? Math.floor(at / 8) % 2 : 0;
  const sway = moving ? (step ? 0.05 : -0.05) * (view === 1 ? 0.6 : 1) : 0;
  g.save(); g.translate(cx, feet - step); g.rotate(sway);
  drawFigure(g, id, 0, 0, h, { view, mirror: dir === 'r' });
  g.restore();
  return true;
}
// a portrait into a w x h box: the painting smoothed, pixel art 1:1 sharp
export function drawPortrait(g, im, x, y, w, h) {
  const smooth = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = im.width > w; if (g.imageSmoothingEnabled) g.imageSmoothingQuality = 'high';
  g.drawImage(im, x, y, w, h);
  g.imageSmoothingEnabled = smooth;
}
