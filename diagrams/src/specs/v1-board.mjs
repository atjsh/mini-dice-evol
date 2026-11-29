import { C, Diagram, art, textWidth } from '../lib.mjs';

// index, code name, English name, v1 Korean name, class, shared, has artwork
const STOPS = [
  ['mapStarter', 'Start', '시작', 'automatic', false, true],
  ['carAccident', 'Car accident', '교통사고', 'automatic', false, false],
  ['rps', 'Rock-paper-scissors', '가위바위보', 'required', true, true],
  ['land1', 'Land 1', '토지', 'optional', true, true],
  ['nightFood', 'Late-night food', '야식', 'automatic', false, false],
  ['moneyCollection1', 'Pool 1', '모임통장', 'automatic', true, false],
  ['gameDev', 'Game dev', '게임개발', 'automatic', false, false],
  ['pickedItem', 'Lost and found', '분실물발견', 'automatic', false, true],
  ['fire', 'Fire', '화재', 'automatic', false, true],
  ['stock', 'Stock', '주식', 'optional', false, true],
  ['land2', 'Land 2', '토지', 'optional', true, true],
  ['minigameEasy', 'Coin toss · medium', '동전 던지기 중급', 'required', false, true],
  ['lottery', 'Lottery', '동전 던지기 초급', 'automatic', false, false],
  ['land3', 'Golden land', '황금토지', 'optional', true, true],
  ['partTimeWork', 'Part-time work', '아르바이트', 'automatic', false, false],
  ['land4', 'Land 4', '토지', 'optional', true, true],
  ['pickedWallet', 'Found wallet', '지갑발견', 'automatic', false, true],
  ['moneyCollection2', 'Pool 2 · donation', '기부', 'automatic', true, false],
  ['book', 'Write a book', '책을 내다', 'automatic', false, false],
  ['land5', 'Land 5', '토지', 'optional', true, true],
  ['moneyCollection3', 'Pool 3 · jackpot', '일확천금 노리기', 'automatic', true, false],
  ['dragonMoney', 'Allowance', '용돈', 'automatic', false, false],
  ['fastCar', 'Speeding', '과속', 'automatic', false, false],
  ['stockUp', 'Boom', '호황기', 'automatic', false, true],
  ['stockDown', 'Crash', '대폭락', 'automatic', false, true],
  ['minigameHard', 'Coin toss · advanced', '동전 던지기 고급', 'required', false, true],
  ['land6', 'Land 6', '토지', 'optional', true, true],
  ['minigameInfinity', 'Coin toss · endless', '동전 던지기 무한', 'required', false, false],
].map(([code, en, ko, cls, shared, hasArt], i) => ({ i, code, en, ko, cls, shared, hasArt }));

const CLASS = { automatic: '#8FA0B5', optional: C.data, required: C.async };

const TW = 120;
const TH = 104;
const GAP = 8;
const COLS = 9;
const ROWS = 7;
const X0 = 40;
const Y0 = 122;
const BW = COLS * TW + (COLS - 1) * GAP;
const BH = ROWS * TH + (ROWS - 1) * GAP;

/** Clockwise from the top-left corner: top row, right side, bottom row, left side. */
function cell(i) {
  if (i <= 8) return [i, 0];
  if (i <= 13) return [8, i - 8];
  if (i <= 22) return [22 - i, 6];
  return [0, 28 - i];
}

let clipSeq = 0;
/** Rounded rectangle with a coloured top edge. */
function edged(d, x, y, w, h, { rx, edge, color, fill, stroke, sw = 1 }) {
  const id = `edge${clipSeq++}`;
  d.rect(x, y, w, h, { fill, rx });
  d.add(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/></clipPath>`);
  d.add(`<rect x="${x}" y="${y}" width="${w}" height="${edge}" fill="${color}" clip-path="url(#${id})"/>`);
  d.rect(x, y, w, h, { stroke, sw, rx });
}

/** Break a name that is wider than the tile at " · ", a hyphen or a space. */
function wrap(name, size, max) {
  // Coin-toss stops always break the same way, so their tiles match.
  if (name.startsWith('Coin toss · ')) return name.split(' · ');
  if (textWidth(name, size, 700) <= max) return [name];
  if (name.includes(' · ')) return name.split(' · ');
  const cut = Math.max(name.lastIndexOf('-'), name.lastIndexOf(' '));
  return cut > 0 ? [name.slice(0, cut + 1).trim(), name.slice(cut + 1)] : [name];
}

function tile(d, s) {
  const [col, row] = cell(s.i);
  const x = X0 + col * (TW + GAP);
  const y = Y0 + row * (TH + GAP);
  const cx = x + TW / 2;
  const start = s.i === 0;
  edged(d, x, y, TW, TH, {
    rx: 10,
    edge: 5,
    color: CLASS[s.cls],
    fill: s.hasArt ? C.paper : C.wash,
    stroke: start ? C.ink : C.rule,
    sw: start ? 1.6 : 1,
  });
  d.text(x + 9, y + 21, String(s.i), { size: 11, weight: 700, fill: C.muted, cls: 'tile-no' });
  if (s.shared) d.icon('gen-users', x + TW - 25, y + 10, 16);
  const names = wrap(s.en, 11.5, TW - 14);
  const two = names.length > 1;
  const artY = y + (two ? 9 : 12);
  if (s.hasArt) {
    d.add(
      `<image href="${art(s.code)}" x="${cx - 24}" y="${artY}" width="48" height="48" preserveAspectRatio="xMidYMid meet" clip-path="inset(0 round 8px)"/>`,
    );
  } else {
    d.text(cx, artY + 35, String(s.i), { size: 30, weight: 700, fill: '#B4BFCC', anchor: 'middle', cls: 'tile-big' });
  }
  let ty = y + (two ? 70 : 77);
  for (const l of names) {
    d.text(cx, ty, l, { size: 11.5, weight: 700, anchor: 'middle', cls: 'tile-name' });
    ty += 13;
  }
  d.text(cx, ty + 1, s.ko, { size: 10, fill: C.muted, anchor: 'middle', cls: 'tile-ko' });
}

/** One die face, drawn as a rounded square with pips. */
function die(d, x, y, size, pips) {
  d.rect(x, y, size, size, { fill: C.paper, stroke: C.ink, sw: 1.6, rx: size * 0.2 });
  const g = [0.27, 0.5, 0.73];
  for (const [px, py] of pips) d.add(`<circle cx="${x + g[px] * size}" cy="${y + g[py] * size}" r="${size * 0.085}" fill="${C.ink}"/>`);
}

export default function build() {
  const d = new Diagram({
    name: 'v1-board',
    width: X0 * 2 + BW,
    height: Y0 + BH + X0,
    title: 'The v1 board · 28 stops',
    subtitle: 'One closed track, read clockwise from Start. The top edge of a tile shows its stop class.',
    desc: 'The 28 stops of the v1 board as a rectangular track: nine along the top, five down the right, nine along the bottom, five up the left. Each tile shows the stop number, its artwork, the English and v1 Korean names, the stop class and whether it touches state shared between players.',
  });

  // start marker and reading direction, above the first tiles
  const pw = d.pill(X0, Y0 - 29, 'START', { size: 10 });
  d.arrow([[X0 + pw + 10, Y0 - 18], [X0 + pw + 74, Y0 - 18]], { color: C.faint });
  d.text(X0 + pw + 84, Y0 - 14, 'clockwise', { size: 12, fill: C.muted });

  for (const s of STOPS) tile(d, s);

  // ── Centre: two facts, then the legend ─────────────────────────────────────
  const cx = X0 + BW / 2;
  const cy = Y0 + BH / 2;
  const count = (f) => STOPS.filter(f).length;

  // facts
  const fy = cy - 78;
  const f1 = '2 dice · move by the sum';
  const f2 = 'passing start pays ₩10,000';
  const w1 = 36 + 6 + 36 + 14 + textWidth(f1, 15, 700);
  const w2 = 44 + 12 + textWidth(f2, 15, 700);
  const fgap = 64;
  let fx = cx - (w1 + fgap + w2) / 2;
  die(d, fx, fy, 36, [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]);
  die(d, fx + 42, fy, 36, [[0, 0], [1, 1], [2, 2]]);
  d.text(fx + 92, fy + 23, f1, { size: 15, weight: 700 });
  fx += w1 + fgap;
  d.add(`<image href="${art('mapStarter')}" x="${fx}" y="${fy - 4}" width="44" height="44" preserveAspectRatio="xMidYMid meet" clip-path="inset(0 round 8px)"/>`);
  d.text(fx + 56, fy + 23, f2, { size: 15, weight: 700 });

  const half = (w1 + fgap + w2) / 2;
  d.line(cx - half, cy, cx + half, cy);

  // legend
  const items = [
    ['automatic', count((s) => s.cls === 'automatic'), CLASS.automatic],
    ['optional', count((s) => s.cls === 'optional'), CLASS.optional],
    ['required', count((s) => s.cls === 'required'), CLASS.required],
    ['shared state', count((s) => s.shared), null],
  ];
  const ly = cy + 26;
  const slot = (half * 2) / items.length;
  items.forEach(([label, num, color], i) => {
    const lx = cx - half + i * slot + (i === 0 ? 0 : 14);
    if (color) edged(d, lx, ly, 30, 26, { rx: 5, edge: 6, color, fill: C.paper, stroke: C.rule });
    else d.icon('gen-users', lx + 3, ly + 1, 24);
    d.text(lx + 42, ly + 11, label, { size: 13, weight: 700 });
    d.text(lx + 42, ly + 27, `${num} stops`, { size: 12, fill: C.muted });
  });

  return d;
}
