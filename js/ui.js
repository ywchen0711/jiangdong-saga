// Dialogue boxes, choices and list menus. Each returns a promise, so story scripts can be
// written as plain async code; the main loop feeds them input and draws them on top.
import { ctx, W, H, text, textW, windowBox, HAND, HAND_D } from './gfx.js?v=13';
import { input } from './input.js?v=13';
import { sfx } from './audio.js?v=13';
import { speaker, L } from './i18n.js?v=13';
import { drawPortrait } from './painted.js?v=13';

// short coloured status tags so the panels show who is poisoned, slowed, shielded... at a glance
const STTAG = {
  poison: ['毒', 'PSN', '#c080ff'], slow: ['緩', 'SLW', '#c0a0ff'], haste: ['速', 'HST', '#80e0ff'], barrier: ['盾', 'SHD', '#a0c8ff'],
  regen: ['再生', 'RGN', '#90ffb0'], brk: ['防↓', 'DEF↓', '#ff9070'], stun: ['麻', 'STN', '#ffff80'], freeze: ['凍', 'FRZ', '#c0f0ff'],
  iced: ['冰甲', 'ICE', '#a0e8ff'], guard: ['守', 'GRD', '#a0c8ff'],
};
const BUFTAG = { pow: ['攻↑', 'ATK↑', '#ffb070'], def: ['防↑', 'DEF↑', '#ffd870'], spd: ['速↑', 'SPD↑', '#80f0ff'] };
// status: the statuses object; buff: optional multipliers ({ pow: 1.35 })
export function statusTags(status, buff) {
  const out = Object.keys(status || {}).filter((k) => status[k] && STTAG[k]).map((k) => ({ s: L(STTAG[k][0], STTAG[k][1]), col: STTAG[k][2] }));
  for (const k of Object.keys(buff || {})) if (buff[k] > 1 && BUFTAG[k]) out.push({ s: L(BUFTAG[k][0], BUFTAG[k][1]), col: BUFTAG[k][2] });
  return out;
}
// split tags into pages that each fit in maxW pixels
export function tagPages(tags, maxW) {
  const pages = []; let cur = [], w = 0;
  for (const t of tags) { const tw = textW(t.s); if (cur.length && w + tw > maxW) { pages.push(cur); cur = []; w = 0; } cur.push(t); w += tw + 4; }
  if (cur.length) pages.push(cur);
  return pages;
}
// draw the page of tags that is showing now (they take turns about once a second)
export function drawTags(tags, x, y, maxW) {
  if (!tags.length) return;
  const pages = tagPages(tags, maxW), pg = pages[Math.floor(performance.now() / 1000) % pages.length];
  let cx = x;
  for (const t of pg) { text(t.s, cx, y, t.col); cx += textW(t.s) + 4; }
}

const stack = [];
export const UI = {
  face: null, auto: false, autoPick: null,
  get active() { return stack.length > 0; },
  update() { const t = stack[stack.length - 1]; if (t) t.update(); },
  draw() { for (const w of stack) w.draw(); },
  clear() { stack.length = 0; },
  depth() { return stack.length; },
  trim(n) { if (stack.length > n) stack.length = n; },
};
let frame = 0;
export function uiTick() { frame++; }

// a raw window (battle target pickers) put on the stack and taken off again
export function pushRaw(w) { stack.push(w); }
export function removeRaw(w) { const i = stack.indexOf(w); if (i >= 0) stack.splice(i, 1); }
// close every window, each answering -1 (a battle menu whose friend has just been put on orders)
export function abortUI() { while (stack.length) { const w = stack[stack.length - 1]; if (w.done) w.done(-1); if (stack[stack.length - 1] === w) stack.pop(); } }
function push(w) { stack.push(w); return new Promise((res) => { w.done = (v) => { const i = stack.indexOf(w); if (i >= 0) stack.splice(i, 1); res(v); }; }); }

// wrap text to a pixel width; \n forces a break
export function wrap(s, w) {
  const out = [];
  for (const para of String(s).split('\n')) {
    let line = '';
    // latin words stay whole; CJK breaks between any two characters
    for (const ch of para.match(/[A-Za-z0-9'".,!?:;()\-]+ ?|./gu) || []) {
      if (textW(line + ch) > w && line) {
        // keep closing punctuation on the line it closes
        if ('，。、！？」』）…：；'.includes(ch)) { out.push(line + ch); line = ''; continue; }
        out.push(line.trimEnd()); line = ch.trimStart();
      } else line += ch;
    }
    out.push(line);
  }
  return out;
}

// ---------- dialogue ----------
export function say(name, msg, { top = false, wait = true, keep = false, face = null } = {}) {
  const who = face || name;
  name = speaker(name);
  // a painted or hand-drawn 48x56 portrait (UI.art) stands on the window's top edge, or under it when the window is at the top;
  // other generals show their small paper-doll face inside the window
  const hasArt = !!(UI.art && who && UI.art(who, true));
  const hasFace = !hasArt && !!(UI.face && who && UI.face(who, true));
  const lines = wrap(msg, W - 40 - (hasFace ? 48 : 0));
  const pages = [];
  for (let i = 0; i < lines.length; i += 3) pages.push(lines.slice(i, i + 3));
  const box = {
    page: 0, shown: 0, waitT: 0,
    y: top ? 6 : H - 70,
    update() {
      if (UI.auto) { this.done(); return; }
      const total = pages[this.page].join('').length;
      if (this.shown < total) {
        this.shown += input.held('a') || input.held('b') ? 3 : 1;
        if (frame % 3 === 0) sfx('text');
        if (input.pressed('a')) this.shown = total;
        return;
      }
      if (!wait) { this.done(); return; }
      if (input.pressed('a') || input.pressed('b')) {
        if (this.page < pages.length - 1) { this.page++; this.shown = 0; sfx('cursor'); }
        else { sfx('cursor'); this.done(); }
      }
    },
    draw() {
      windowBox(4, this.y, W - 8, 64);
      if (hasArt) {
        const im = UI.art(who), ay = top ? this.y + 66 : this.y - 66;
        windowBox(6, ay, 58, 66);
        ctx.fillStyle = '#000'; ctx.fillRect(10, ay + 4, 50, 58);
        if (im) drawPortrait(ctx, im, 11, ay + 5, 48, 56);
      }
      const nx = hasArt ? 66 : 8;
      if (name) { windowBox(nx, this.y - 15, textW(name) + 14, 18); text(name, nx + 7, this.y - 12, '#f8e070'); }
      let left = this.shown;
      const fc = hasFace ? UI.face(who) : null;
      if (hasFace) { ctx.fillStyle = '#100a14'; ctx.fillRect(12, this.y + 8, 40, 48); if (fc) ctx.drawImage(fc, 0, 0, 36, 36, 12, this.y + 10, 40, 40); }
      const tx = hasFace ? 60 : 16;
      pages[this.page].forEach((ln, i) => {
        const part = ln.slice(0, Math.max(0, left));
        left -= ln.length;
        text(part, tx, this.y + 10 + i * 16);
      });
      const total = pages[this.page].join('').length;
      if (this.shown >= total && wait && (frame >> 4) % 2) ctx.drawImage(HAND_D, W - 22, this.y + 50);
    },
  };
  void keep;
  return push(box);
}
// several lines from the same speaker
export async function talk(name, ...msgs) { for (const m of msgs) await say(name, m); }

// shorten a string with "…" so it fits in w pixels
export function fit(s, w) {
  s = String(s);
  if (textW(s) <= w) return s;
  while (s.length > 1 && textW(s + '…') > w) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

// ---------- list menus ----------
// items: [{ label, right, disabled, color }] or strings
// back: the answer the cancel button gives when the menu can't simply be closed ("no thanks" on a question)
export function menu(items, { x = 150, y = 60, w, cols = 1, cancel = true, back = null, title, start = 0, onMove, rowH = 16, maxRows = 9, drawExtra, keys } = {}) {
  items = items.map((it) => (typeof it === 'string' ? { label: it } : it));
  // a window sized to its contents never grows past the screen
  const colW = w ? Math.floor((w - 20) / cols) : Math.min(Math.floor((W - 30) / cols), Math.max(...items.map((it) => textW(it.label) + (it.icon ? 18 : 0) + (it.right ? textW(String(it.right)) + 14 : 0))) + 8);
  w = w || colW * cols + 26;
  const rows = Math.ceil(items.length / cols), vis = Math.min(rows, maxRows);
  const h = vis * rowH + 12 + (title ? 16 : 0);
  if (x + w > W - 2) x = W - 2 - w;
  if (y + h > H - 2) y = H - 2 - h;
  const m = {
    i: Math.min(start, items.length - 1), scroll: 0,
    update() {
      const n = items.length;
      let moved = false;
      if (input.repeat('down')) { this.i = (this.i + cols) % (Math.ceil(n / cols) * cols); if (this.i >= n) this.i = this.i % cols; moved = true; }
      if (input.repeat('up')) { this.i -= cols; if (this.i < 0) { this.i += Math.ceil(n / cols) * cols; while (this.i >= n) this.i -= cols; } moved = true; }
      if (cols > 1 && input.repeat('right')) { this.i = this.i % cols === cols - 1 || this.i + 1 >= n ? this.i - (this.i % cols) : this.i + 1; moved = true; }
      if (cols > 1 && input.repeat('left')) { this.i = this.i % cols === 0 ? Math.min(n - 1, this.i + cols - 1) : this.i - 1; moved = true; }
      if (moved) { sfx('cursor'); if (onMove) onMove(this.i); }
      const r = Math.floor(this.i / cols);
      if (r < this.scroll) this.scroll = r;
      if (r >= this.scroll + vis) this.scroll = r - vis + 1;
      // extra keys a caller can listen for (left/right to change a value in place)
      if (keys) for (const k of Object.keys(keys)) if (input.repeat(k) || input.pressed(k)) { if (keys[k](this.i) !== false) { this.done({ key: k, i: this.i }); return; } }
      if (input.pressed('a')) {
        if (items[this.i].disabled) { sfx('buzz'); return; }
        sfx('ok'); this.done(this.i);
      } else if (input.pressed('b') && back != null) { sfx('cancel'); this.done(back); }
      else if (cancel && input.pressed('b')) { sfx('cancel'); this.done(-1); }
    },
    draw() {
      windowBox(x, y, w, h);
      let oy = y + 6;
      if (title) { text(title, x + 10, oy, '#f8e070'); oy += 16; }
      for (let k = this.scroll * cols; k < Math.min(items.length, (this.scroll + vis) * cols); k++) {
        const it = items[k], cx = x + 18 + (k % cols) * colW, cy = oy + (Math.floor(k / cols) - this.scroll) * rowH;
        // a long name is shortened with "…" rather than running into the number on its right
        const rs = it.right !== undefined ? String(it.right) : '';
        // an optional 16px icon before the label (item pictures)
        if (it.icon) it.icon(cx, cy - 2);
        const lx = cx + (it.icon ? 18 : 0);
        text(fit(it.label, colW - 6 - (it.icon ? 18 : 0) - (rs ? textW(rs) + 6 : 0)), lx, cy, it.disabled ? '#8088a8' : it.color || '#f8f8f8');
        if (rs) text(rs, cx + colW - 6, cy, it.disabled ? '#8088a8' : it.rcolor || '#f8f8f8', { align: 'right' });
      }
      // the more-above / more-below arrows sit on the window's frame, clear of the numbers in the right column
      if (this.scroll > 0 && (frame >> 3) % 2) text('▲', x + w / 2, y - 5, '#f8e070', { align: 'center' });
      if (this.scroll + vis < rows && (frame >> 3) % 2) text('▼', x + w / 2, y + h - 8, '#f8e070', { align: 'center' });
      const r = Math.floor(this.i / cols) - this.scroll;
      ctx.drawImage(HAND, x + 4 + (this.i % cols) * colW + ((frame >> 3) % 2), oy + r * rowH + 1);
      if (drawExtra) drawExtra(this.i);
    },
  };
  if (onMove) onMove(m.i);
  if (UI.auto) { const v = UI.autoPick ? UI.autoPick(items, { cancel, title }) : items.findIndex((it) => !it.disabled); return Promise.resolve(v); }
  return push(m);
}
// a window of explanation, wrapped to fit; used under skill and special menus
export function descBox(s, y = H - 52) {
  if (!s) return;
  // a little narrower than the screen, leaving the music button in the corner clear
  const lines = wrap(s, W - 56).slice(0, 4), h = lines.length * 14 + 10;
  windowBox(4, Math.min(y, H - h - 2), W - 34, h);
  lines.forEach((l, i) => text(l, 14, Math.min(y, H - h - 2) + 6 + i * 14));
}
export function choice(options, opts = {}) { return menu(options, { x: W - 140, y: H - 70 - options.length * 16 - 16, cancel: false, ...opts }); }
export async function ask(name, msg, options, opts) {
  name = speaker(name);
  // the question stays on screen while the choice is open
  const lines = wrap(msg, W - 40).slice(0, 3);
  const box = { update() {}, draw() { windowBox(4, H - 70, W - 8, 64); if (name) { windowBox(8, H - 85, textW(name) + 14, 18); text(name, 15, H - 82, '#f8e070'); } lines.forEach((l, i) => text(l, 16, H - 60 + i * 16)); } };
  stack.push(box);
  const r = await choice(options, opts);
  stack.splice(stack.indexOf(box), 1);
  return r;
}
// a window that just sits there until removed (shop gold, status panels)
export function panel(draw) { const p = { update() {}, draw }; stack.push(p); return () => { const i = stack.indexOf(p); if (i >= 0) stack.splice(i, 1); }; }
// a short centred message
export function notice(msg, frames = 0) {
  const w = Math.min(W - 20, textW(msg) + 24);
  const n = { t: 0, update() { this.t++; if (UI.auto || (frames && this.t > frames) || (!frames && (input.pressed('a') || input.pressed('b')))) { this.done(); } }, draw() { windowBox((W - w) / 2, 120, w, 26); text(msg, W / 2, 127, '#f8f8f8', { align: 'center' }); } };
  return push(n);
}
// wait for A or B
// resolves true for A (confirm) and false for B (back)
export function pressKey() { const w = { update() { if (input.pressed('a')) { sfx('ok'); this.done(true); } else if (input.pressed('b')) { sfx('cancel'); this.done(false); } }, draw() {} }; return push(w); }
// wait some frames inside a script
export function wait(frames) { const w = { t: 0, update() { if (++this.t >= frames) this.done(); }, draw() {} }; return push(w); }
