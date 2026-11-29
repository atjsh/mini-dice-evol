import { C, Diagram } from '../lib.mjs';

const X0 = 230; // x of 0 s
const PX = 170; // pixels per second
const SECONDS = 7;
const ROW_GAP = 112; // Player line to Primary line
const TX = (t) => X0 + t * PX;

/** An event: a dot on the row line, its name and time above or below. */
function event(d, y, t, name, color, side, note) {
  const x = TX(t);
  d.add(`<circle cx="${x}" cy="${y}" r="5.5" fill="${color}" stroke="${C.paper}" stroke-width="2"/>`);
  const when = `${t.toFixed(1)} s${note ? ` · ${note}` : ''}`;
  const [ny, ty] = side === 'above' ? [y - 30, y - 14] : [y + 23, y + 39];
  d.text(x, ny, name, { size: 12, weight: 700, fill: color, anchor: 'middle', halo: true, cls: 'event' });
  d.text(x, ty, when, { size: 11.5, fill: C.muted, anchor: 'middle', halo: true, cls: 'event-time' });
}

/** One example: heading band, Player row, Primary row with its draw window, time axis. Returns the y below it. */
function example(d, top, { title, tint, player, primary, win }) {
  const left = 40;
  const right = 1460;
  d.rect(left, top, right - left, 24, { fill: tint });
  d.text(left + 12, top + 16.5, title, { size: 12, weight: 700, cls: 'section' });

  const py = top + 84;
  const qy = py + ROW_GAP;
  const ay = qy + 60;

  // second grid
  for (let s = 0; s <= SECONDS; s++) {
    d.line(TX(s), top + 34, TX(s), ay, { stroke: C.rule, dash: '2 4' });
    d.line(TX(s), ay, TX(s), ay + 6, { stroke: C.faint });
    d.text(TX(s), ay + 21, `${s} s`, { size: 11.5, fill: C.muted, anchor: 'middle', cls: 'tick' });
  }
  d.line(TX(0), ay, TX(SECONDS), ay, { stroke: C.faint });

  // draw window, on the Primary row
  d.rect(TX(win[0]), qy - 11, (win[1] - win[0]) * PX, 44, { fill: '#DCEAFA', rx: 4 });
  d.text(TX((win[0] + win[1]) / 2), qy + 22, 'draw window · 2 s', { size: 12, weight: 600, fill: C.data, anchor: 'middle', cls: 'window' });

  // rows
  for (const [y, icon, label] of [[py, 'gen-mobile-client', 'Player'], [qy, 'tech/postgresql', 'Primary']]) {
    d.icon(icon, left + 12, y - 16, 32);
    d.text(left + 54, y + 4.5, label, { size: 13, weight: 700 });
    d.line(TX(0) - 18, y, TX(SECONDS) + 12, y, { stroke: C.faint, sw: 1.4 });
  }
  for (const e of player) event(d, py, ...e);
  for (const e of primary) event(d, qy, ...e);
  return ay + 30;
}

export default function build() {
  const d = new Diagram({
    name: 'land-timing',
    width: 1500,
    height: 700,
    title: 'Land draw timing · two examples',
    subtitle: 'The cutoff is counted from the first entry, so a late delivery moves the draw window, not its length.',
    desc: 'Two timelines of a land order from 0 to 7 seconds, one with prompt delivery and one with delayed delivery, showing what the player and the primary do and when.',
  });

  let y = example(d, 100, {
    title: 'Prompt delivery',
    tint: '#EEF2F6',
    win: [0.5, 2.5],
    player: [
      [0.0, 'tap', C.ink, 'above'],
      [0.1, 'SUBMITTED', C.async, 'below'],
      [2.6, 'check', C.ink, 'above'],
      [3.0, 'result', C.good, 'below'],
    ],
    primary: [
      [0.5, 'ENTERED', C.data, 'above'],
      [2.5, 'cutoff', C.data, 'above'],
    ],
  });

  y = example(d, y + 14, {
    title: 'Delayed delivery · slow relay or cold start',
    tint: '#FDF1E7',
    win: [4.0, 6.0],
    player: [
      [0.0, 'tap', C.ink, 'above'],
      [0.1, 'SUBMITTED', C.async, 'below'],
      [3.0, 'check', C.ink, 'above', 'not seen yet'],
      [4.3, 'check', C.ink, 'below', 'ENTERED, learns the cutoff'],
      [6.2, 'check', C.ink, 'above'],
      [6.7, 'result', C.good, 'below'],
    ],
    primary: [
      [4.0, 'ENTERED', C.data, 'above'],
      [6.0, 'cutoff', C.data, 'above'],
    ],
  });

  d.text(40, y + 20, "Times are illustrative. The first check comes from Intake's hint; later ones from the primary.", { size: 12, fill: C.muted });
  d.height = Math.round(y + 20 + 28);
  return d;
}
