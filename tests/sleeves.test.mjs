// The sleeve maker: lettering fits, colours are readable, looks are stable, and titles can't inject markup.
import assert from 'node:assert/strict';
import { THEMES, STICKERS, dealLooks, resolveLook, lookCode, readLookCode, fit, sleeve, boxSet, banner, chewed, shout } from '../js/sleeves.js';

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { process.exitCode = 1; console.log('FAIL', name, '\n  ', e.message); } };
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const video = (id, x = {}) => ({ id, title: id, added: `2026-10-0${1 + (id.length % 8)}T10:00:00Z`, duration: 252, ...x });
const TITLES = ['Cat', 'Harbour at dawn', 'Flower close-up', 'My really quite long video about going to the seaside with everyone', 'Supercalifragilisticexpialidocious', '2026-10-09 14.32.10', 'IMG 4821', 'Été à Zürich', '日本の夏', 'जन्मदिन की शुभकामनाएं', 'A'.repeat(90), 'I', ''];

test('readable colours', () => { for (const t of THEMES) {
  assert.ok(contrast(t.ink, t.bg) >= 4.5, `${t.name}: ink ${contrast(t.ink, t.bg).toFixed(2)}`);
  assert.ok(contrast(t.word, t.bg) >= 3, `${t.name}: accent lettering ${contrast(t.word, t.bg).toFixed(2)}`);
  assert.ok(contrast('#14110B', t.ac) >= 4.5, `${t.name}: sticker`);
} });
test('every title fits its box', () => { for (const title of TITLES) for (const lines of [1, 2, 3]) for (const [width, height] of [[172, 98], [172, 42], [1200, 112]]) {
  const f = fit(title, { width, height, lines });
  assert.ok(f.height <= height + 0.5, `${title}: ${f.height} high in ${height}`);
  assert.ok(f.rows.length <= lines);
  for (const r of f.rows) assert.ok(r.len <= width + 0.01 && r.size > 0 && r.stretch >= 62 && r.stretch <= 125, `${title}: ${JSON.stringify(r)}`);
} });
test('no words are lost', () => assert.equal(fit('Street food tour', { width: 172, height: 98 }).rows.map(r => r.text).join(' '), 'STREET FOOD TOUR'));
test('looks are stable and neighbours differ', () => {
  const files = Array.from({ length: 30 }, (_, i) => video(`v${i}`, { added: `2026-10-${String(i + 1).padStart(2, '0')}T10:00:00Z` }));
  const looks = dealLooks(files);
  assert.deepEqual(dealLooks([...files].reverse()), looks);
  assert.deepEqual(dealLooks([...files, video('later', { added: '2027-01-01T00:00:00Z' })]).v3, looks.v3);
  for (let i = 1; i < 30; i++) for (const kind of ['theme', 'layout']) assert.notEqual(looks[`v${i}`][kind], looks[`v${i - 1}`][kind]);
  assert.ok(new Set(Object.values(looks).map(l => l.theme)).size === THEMES.length);
});
test('a series shares one colour', () => { const l = dealLooks([video('a', { series: 'Trip' }), video('bbb'), video('ccccc', { series: 'Trip' })]); assert.equal(l.a.theme, l.ccccc.theme); });
test('choices win over the automatic look, and bad ones are ignored', () => {
  const auto = { theme: 'pine', layout: 'tall' };
  assert.deepEqual(resolveLook(auto), { theme: 'pine', sticker: 'time', layout: 'tall' });
  assert.deepEqual(resolveLook(auto, null, { theme: 'nope', sticker: 'wow' }, { theme: 'cobalt', sticker: 'new' }), { theme: 'cobalt', sticker: 'wow', layout: 'tall' });
});
test('link codes', () => {
  for (const t of THEMES) for (const s of STICKERS) assert.deepEqual(readLookCode(lookCode({ theme: t.id, sticker: s.id })), { theme: t.id, sticker: s.id });
  for (const bad of ['', undefined, 'nope-wow', '"><img>']) assert.equal(readLookCode(bad), null);
});
test('titles cannot add markup', () => {
  const evil = '<img src=x onerror=alert(1)> "\' &';
  for (const layout of ['stripes', 'poster', 'frame', 'sandwich', 'tall']) assert.ok(!/<img src=x/i.test(sleeve({ ...video('x'), title: evil }, { theme: 'pine', sticker: 'time', layout })));
  for (const html of [boxSet(evil, [{ title: evil }], 'pine'), banner(evil), chewed(evil, 'pine'), shout([evil])]) assert.ok(!/<img src=x/i.test(html));
});
test('every look prints without broken numbers', () => { for (const title of TITLES) for (const theme of THEMES) for (const s of STICKERS) for (const layout of ['stripes', 'poster', 'frame', 'sandwich', 'tall']) for (const duration of [0, 98, 9000]) assert.ok(!/NaN|undefined|Infinity/.test(sleeve({ ...video('x'), title, duration }, { theme: theme.id, sticker: s.id, layout }))); });
console.log(`${passed} passed`);
