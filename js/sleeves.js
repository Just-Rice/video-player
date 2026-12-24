// Prints a box sleeve for any video: colours, lettering stretched to fit, picture and sticker.
// Pure functions that return markup, so they can be tested without a browser. Rules: DESIGN.md.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const INK = '#14110B';

// bg: the ground, ink: lettering, ac: stickers and bars, word: the accent when it is used for lettering.
export const THEMES = [
  { id: 'cobalt', name: 'Cobalt', bg: '#1F3BFF', ink: '#FFFFFF', ac: '#FF7A45', word: '#FF9466' },
  { id: 'tomato', name: 'Tomato', bg: '#D92A12', ink: '#FFFFFF', ac: '#FFC21A', word: '#FFC21A' },
  { id: 'bubblegum', name: 'Bubblegum', bg: '#FF93C2', ink: '#6B042B', ac: '#FFF04D', word: '#6B042B' },
  { id: 'pine', name: 'Pine', bg: '#0A6B43', ink: '#FFF3C4', ac: '#FF7A5C', word: '#FFA48F' },
  { id: 'blackout', name: 'Blackout', bg: '#14110B', ink: '#FFFFFF', ac: '#7FD8E8', word: '#7FD8E8' },
  { id: 'lagoon', name: 'Lagoon', bg: '#12A5AE', ink: '#04292C', ac: '#FFF3C4', word: '#04292C' },
];
export const STICKERS = [
  { id: 'time', name: 'Running time' },
  { id: 'new', name: 'NEW' },
  { id: 'wow', name: 'WOW' },
  { id: 'ten', name: '10/10' },
  { id: 'none', name: 'No sticker' },
];
export const themeOf = id => THEMES.find(t => t.id === id);
const stickerOf = id => STICKERS.find(s => s.id === id);

// ---------- which look a video gets ----------
function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
const LAYOUTS = ['stripes', 'poster', 'frame', 'sandwich', 'tall'];

// Automatic looks for a whole gallery. They come from each video's id, so they never change by
// themselves, except that a box never repeats the colour or layout of the two before it.
// Episodes of one series share a colour, so the series reads as a box set.
export function dealLooks(files) {
  const looks = {};
  const bySeries = {};
  const recent = { theme: [], layout: [] };
  const next = (kind, count, start) => { let i = start % count; while (recent[kind].includes(i)) i = (i + 1) % count; return i; };
  for (const f of [...files].sort((a, b) => a.added.localeCompare(b.added))) {
    const theme = bySeries[f.series] ?? next('theme', THEMES.length, hash(f.series || f.id));
    const layout = next('layout', LAYOUTS.length, hash(`${f.id}/layout`));
    if (f.series) bySeries[f.series] = theme;
    recent.theme = [...recent.theme.slice(-1), theme];
    recent.layout = [...recent.layout.slice(-1), layout];
    looks[f.id] = { theme: THEMES[theme].id, layout: LAYOUTS[layout] };
  }
  return looks;
}

// The look to show: the first valid choice wins, then the automatic one.
export function resolveLook(auto = {}, ...choices) {
  return {
    theme: choices.find(c => themeOf(c?.theme))?.theme || auto.theme || THEMES[0].id,
    sticker: choices.find(c => stickerOf(c?.sticker))?.sticker || 'time',
    layout: auto.layout || LAYOUTS[0],
  };
}

// "pine-wow" at the end of a shared link.
export const lookCode = look => `${look.theme}-${look.sticker}`;
export function readLookCode(code) {
  const [theme, sticker] = String(code || '').split('-');
  return themeOf(theme) ? { theme, sticker: stickerOf(sticker) ? sticker : undefined } : null;
}

// ---------- lettering ----------
// Letter widths of Archivo Black at 100% width, in ems.
const WIDTHS = {};
for (const [w, chars] of [[0.67, '0123456789FJL$€£'], [0.78, 'ABCDRVXY'], [0.72, 'EPSTZ'], [0.83, 'GHKNOQU'], [0.37, 'I'], [0.97, 'M'], [1, 'W@%'], [0.18, ' '], [0.33, '-.,:!'], [0.28, "'’"], [0.61, '?'], [0.89, '&'], [0.39, '()'], [0.31, '/']]) for (const c of chars) WIDTHS[c] = w;
const widthOf = text => [...text].reduce((sum, c) => sum + (WIDTHS[c] ?? (c.codePointAt(0) >= 0x2E80 ? 1 : 0.78)), 0) || 0.5;
// How much narrower or wider the letters get at each font-stretch.
const STRETCH = [[62, 0.647], [80, 0.814], [100, 1], [125, 1.213]];
function stretchFor(ratio) {
  if (ratio <= STRETCH[0][1]) return 62;
  for (let i = 1; i < STRETCH.length; i++) {
    const [s1, r1] = STRETCH[i - 1], [s2, r2] = STRETCH[i];
    if (ratio <= r2) return Math.round(s1 + (ratio - r1) / (r2 - r1) * (s2 - s1));
  }
  return 125;
}
const NARROWEST = 0.647, WIDEST = 1.7; // beyond this a word stops short of the edge instead of smearing

// Every way to break words into exactly k lines, in order.
function* breaks(words, k) {
  if (k === 1) { yield [words.join(' ')]; return; }
  for (let i = 1; i <= words.length - k + 1; i++) for (const rest of breaks(words.slice(i), k - 1)) yield [words.slice(0, i).join(' '), ...rest];
}

function wordsOf(text) {
  let words = String(text).toLocaleUpperCase().trim().split(/\s+/).filter(Boolean)
    .flatMap(w => { const c = [...w]; return c.length > 22 ? c.reduce((a, x, i) => { if (i % 18 === 0) a.push(''); a[a.length - 1] += x; return a; }, []) : [w]; });
  if (words.length > 12) words = [...words.slice(0, 11), `${words[11]}…`];
  return words.length ? words : ['UNTITLED'];
}

// Breaks a title into lines that each fill the width, and together fill the height as well as they can.
export function fit(text, { width, height, lines = 3, gap = 8 }) {
  const words = wordsOf(text);
  let best = null;
  for (let k = 1; k <= Math.min(lines, words.length); k++) {
    for (const parts of breaks(words, k)) {
      const rows = parts.map(t => ({ text: t, w: widthOf(t), rise: /[^\x20-\x7E’…]/.test(t) ? 0.95 : 0.7 })); // accents and other scripts stand taller
      const room = height - gap * (k - 1);
      const tallest = r => width / (r.w * NARROWEST);
      const used = x => rows.reduce((sum, r) => sum + Math.min(x, tallest(r)) * r.rise, 0);
      let lo = 1, hi = 2000;
      for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (used(mid) > room) hi = mid; else lo = mid; }
      let area = 0, smear = 0;
      for (const r of rows) {
        r.size = Math.min(lo, tallest(r));
        const ratio = width / (r.w * r.size);
        r.len = ratio > WIDEST ? r.w * r.size * WIDEST : width;
        r.stretch = stretchFor(Math.min(ratio, WIDEST));
        area += r.size * r.rise * r.len;
        smear += Math.max(0, ratio - 1.3);
      }
      const sizes = rows.map(r => r.size * r.rise);
      const even = Math.min(1, 0.3 + 1.4 * Math.min(...sizes) / Math.max(...sizes)); // no tiny line next to a huge one
      const short = rows.filter(r => r.len < width).length;
      const score = area * even * 0.75 ** short * Math.max(0.1, 1 - 0.5 * smear / k);
      if (!best || score > best.score) best = { score, rows };
    }
  }
  let y = 0;
  for (const r of best.rows) { y += r.size * r.rise; r.y = y; y += gap; }
  return { rows: best.rows, height: y - gap };
}

const n = x => Number(x.toFixed(1));
const textRow = (r, x, y, fill) => `<text x="${n(x)}" y="${n(y)}" textLength="${n(r.len)}" lengthAdjust="spacingAndGlyphs" font-size="${n(r.size)}" fill="${fill}" style="font-stretch:${r.stretch}%">${esc(r.text)}</text>`;

// Lettering in a box on a sleeve. The last line takes the accent colour when there are several.
function words(text, box, theme, { lines = 3, anchor = 'top' } = {}) {
  const f = fit(text, { width: box.w, height: box.h, lines });
  const top = anchor === 'bottom' ? box.y + box.h - f.height : anchor === 'middle' ? box.y + (box.h - f.height) / 2 : box.y;
  return f.rows.map((r, i) => textRow(r, box.x, top + r.y, i && i === f.rows.length - 1 ? theme.word : theme.ink)).join('');
}

// A big stretched heading, with a plain copy for screen readers.
export function banner(text, { width = 1200, line = 112, lines = 2, smallest = 0.55 } = {}) {
  let f;
  const count = wordsOf(text).length;
  for (let k = 1; k <= lines; k++) {
    f = fit(text, { width, height: line * k + 10 * (k - 1), lines: k, gap: line * 0.12 });
    if (Math.min(...f.rows.map(r => r.size * r.rise)) >= line * smallest || k >= count) break;
  }
  return `<span class="vh">${esc(text)}</span><svg class="type" aria-hidden="true" viewBox="0 0 ${width} ${n(f.height + 2)}">${f.rows.map(r => textRow(r, 0, r.y, 'currentColor')).join('')}</svg>`;
}

// Big words with the line breaks chosen by hand, for the empty, error and ending screens.
export function shout(lines, { width = 360, height = 78 } = {}) {
  let y = 0;
  const rows = lines.map(t => { const [r] = fit(t.replace(/ /g, '\u00A0'), { width, height, lines: 1 }).rows; r.text = t.toUpperCase(); y += r.size * 0.7; const out = textRow(r, 0, y, 'currentColor'); y += 10; return out; });
  return `<span class="vh">${esc(lines.join(' ').toLowerCase().replace(/^./, c => c.toUpperCase()))}</span><svg class="type" aria-hidden="true" viewBox="0 0 ${width} ${n(y - 8)}">${rows.join('')}</svg>`;
}

// ---------- the sleeve ----------
const fmt = s => { s = Math.floor(Number(s) || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };

function burst(x, y, r, text, theme, turn = -12) {
  if (!text) return '';
  let points = '';
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, q = i % 2 ? r * 0.84 : r; points += `${n(Math.cos(a) * q)},${n(Math.sin(a) * q)} `; }
  const size = r * 0.52, len = Math.min(r * 1.45, widthOf(text) * size);
  return `<g transform="translate(${x} ${y}) rotate(${turn})"><polygon points="${points.trim()}" fill="${theme.ac}"/><text x="${n(-len / 2)}" y="${n(size * 0.35)}" textLength="${n(len)}" lengthAdjust="spacingAndGlyphs" font-size="${n(size)}" fill="${INK}">${esc(text)}</text></g>`;
}
const small = (text, x, y, w, theme, size = 15) => { if (!text) return ''; const len = Math.min(w, widthOf(text.toUpperCase()) * size); return `<text x="${n(x)}" y="${y}" textLength="${n(len)}" lengthAdjust="spacingAndGlyphs" font-size="${size}" fill="${theme.ink}">${esc(text)}</text>`; };
const bar = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;

// Each layout: where the picture sits (percent of the sleeve) and what is printed over it.
const PRINT = {
  stripes: { pic: 'left:0;top:51%;width:100%;height:49%', print: (t, o) => words(o.title, { x: 14, y: 22, w: 172, h: 98 }, t)
    + bar(0, 130, 200, 10, t.ac) + bar(0, 144, 200, 6, t.ink) + bar(0, 154, 200, 3, t.ac) + burst(158, 198, 31, o.sticker, t) },
  poster: { pic: 'left:0;top:0;width:100%;height:58%', print: (t, o) => words(o.title, { x: 14, y: 216, w: 172, h: o.time ? 96 : 118 }, t)
    + small(o.time, 14, 337, 80, t) + burst(44, 42, 31, o.sticker, t) },
  frame: { pic: 'left:7%;top:31%;width:86%;height:42%', print: (t, o) => words(o.title, { x: 14, y: 18, w: 172, h: 80 }, t, { anchor: 'middle' })
    + `<rect x="14" y="108.5" width="172" height="147" fill="none" stroke="${t.ink}" stroke-width="4"/>` + words(o.length, { x: 14, y: 272, w: 172, h: 42 }, t, { lines: 1 }) + bar(14, 326, 172, 8, t.ac) + (o.time ? burst(166, 250, 29, o.sticker, t, 10) : '') },
  sandwich: { pic: 'left:0;top:28%;width:100%;height:42%', print: (t, o) => {
    const all = o.title.trim().split(/\s+/);
    const cut = all.length > 1 ? Math.max(1, Math.floor(all.length / 2)) : 0;
    return (cut ? words(all.slice(0, cut).join(' '), { x: 14, y: 16, w: 172, h: 68 }, t, { lines: 2, anchor: 'middle' }) : bar(14, 30, 172, 12, t.ac) + bar(14, 50, 172, 7, t.ink) + bar(14, 65, 172, 4, t.ac))
      + words(all.slice(cut).join(' '), { x: 14, y: 257, w: 172, h: 79 }, t, { anchor: 'middle' }) + burst(164, 104, 29, o.sticker, t, 10);
  } },
  tall: { pic: 'left:0;top:36%;width:100%;height:64%', print: (t, o) => words(o.title, { x: 14, y: 18, w: 172, h: 92 }, t, { anchor: 'middle' })
    + burst(42, 306, 31, o.sticker, t) },
};

const stickerText = (id, f) => (id === 'time' ? (f.duration ? fmt(f.duration) : '') : id === 'none' ? '' : stickerOf(id)?.name || '');
export const themeVars = id => { const t = themeOf(id) || THEMES[0]; return `--bg:${t.bg};--ink:${t.ink};--ac:${t.ac};--word:${t.word}`; };

// The front of the box. The caller fills in the <img>, because pictures have fallbacks to try.
export function sleeve(f, look) {
  const t = themeOf(look.theme) || THEMES[0];
  const l = PRINT[look.layout] || PRINT.stripes;
  const print = l.print(t, {
    title: f.title || 'Untitled',
    sticker: stickerText(look.sticker, f),
    time: look.sticker !== 'time' && f.duration ? fmt(f.duration) : '',
    length: f.duration ? fmt(f.duration) : String(f.added || '').slice(0, 4) || 'TAPE',
  });
  return `<span class="sleeve" style="${themeVars(look.theme)}"><span class="pic" style="${l.pic}">${reelMark}<img alt="" loading="lazy"></span><svg class="print" aria-hidden="true" viewBox="0 0 200 350">${print}</svg></span>`;
}
// Shown where the picture goes until there is one.
const reelMark = `<svg class="reel-mark" aria-hidden="true" viewBox="0 0 120 60"><circle cx="30" cy="30" r="22"/><circle cx="90" cy="30" r="22"/><path d="M30 52h60"/><circle cx="30" cy="30" r="7"/><circle cx="90" cy="30" r="7"/></svg>`;

// A series is a box set: spines side by side with the series name running across them.
export function boxSet(name, episodes, theme) {
  const t = themeOf(theme) || THEMES[0];
  const shown = episodes.slice(0, 3);
  const w = 180 / shown.length;
  const title = fit(name, { width: 164, height: 92, lines: 3 });
  const top = 14, under = top + title.height + 12;
  const cut = text => { let s = text; while (s.length > 1 && widthOf(s.toUpperCase()) * 11 > 222 - under) s = s.slice(0, -1); return s === text ? s : `${s.trim()}…`; };
  return `<span class="set" style="${themeVars(theme)}">${shown.map((e, i) => `<span class="set-spine" style="left:${n(w * i / 1.8)}%;width:calc(${n(w / 1.8)}% - ${i < shown.length - 1 ? 4 : 0}px)"><img alt="" loading="lazy" data-episode="${i}"></span>`).join('')}
    <svg class="print" aria-hidden="true" viewBox="0 0 180 300">${title.rows.map((r, i) => textRow(r, 8, top + r.y, i && i === title.rows.length - 1 ? t.word : t.ink)).join('')}
    ${shown.map((e, i) => `<text transform="translate(${n(w * (i + 0.5) + 4.5)} 222) rotate(-90)" font-size="14" fill="${t.ink}" style="font-stretch:88%;font-weight:800">${esc(cut(e.title))}</text>`).join('')}
    ${episodes.length > 3 ? burst(150, 262, 25, `${episodes.length} EPS`, t, 8) : ''}</svg></span>`;
}

// ---------- the tape ----------
// Two reels: tape leaves the left one and winds onto the right one as the video plays.
export const reelRadius = done => ({ left: Math.sqrt(3600 - 2900 * done), right: Math.sqrt(700 + 2900 * done) });
export const reel = side => `<svg class="reel" id="reel-${side}" aria-hidden="true" viewBox="-64 -64 128 128"><circle r="62" fill="#2B261C"/><circle class="reel-tape" r="${side === 'left' ? 60 : 26.5}" fill="#7A5230"/><g class="reel-hub"><circle r="22" fill="#fff"/><path d="M0-22V-12M19 11 10.4 6M-19 11-10.4 6" stroke="${INK}" stroke-width="6"/></g></svg>`;

// The chewed tape on the error screen, with the video's own name on its label.
export function chewed(title, theme) {
  const t = themeOf(theme) || THEMES[0];
  const loop = 'M96 190C40 120 20 60 80 40s90 70 30 90-90-70 20-105 190 20 150 75-150 10-110-45 140-20 130 40-80 60-60 95';
  const [r] = fit(title, { width: 206, height: 21, lines: 1 }).rows;
  return `<svg class="chewed" aria-hidden="true" viewBox="0 0 350 300"><path d="${loop}" fill="none" stroke="#5A1207" stroke-width="13" stroke-linecap="round"/><path d="${loop}" fill="none" stroke="#8F2413" stroke-width="3"/><rect x="38" y="168" width="274" height="128" rx="10" fill="${INK}"/><rect x="62" y="184" width="226" height="42" rx="4" fill="${t.bg === INK ? '#FFF6DF' : t.bg}"/>${textRow(r, 72, 205 + r.size * 0.35, t.bg === INK ? INK : t.ink)}<circle cx="112" cy="260" r="25" fill="#FFF6DF"/><circle cx="238" cy="260" r="25" fill="#FFF6DF"/><circle cx="112" cy="260" r="10" fill="${INK}"/><circle cx="238" cy="260" r="10" fill="${INK}"/></svg>`;
}
