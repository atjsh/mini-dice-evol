import { C, Diagram } from '../lib.mjs';

/** One rule card: number, rule, why it is safe. */
function rule(d, x, y, w, n, title, lines, color) {
  const h = 46 + lines.length * 17 + 10;
  d.rect(x, y, w, h, { fill: C.paper, stroke: C.rule, sw: 1.2, rx: 10, box: true });
  d.rect(x, y, 6, h, { fill: color, rx: 3 });
  d.step(n, x + 30, y + 24, color);
  d.text(x + 52, y + 29, title, { size: 14, weight: 700 });
  lines.forEach((l, i) => d.text(x + 52, y + 52 + i * 17, l, { size: 12.5, fill: C.muted }));
  return y + h;
}

/** An order chip on an arrival timeline. */
function chip(d, x, y, text, color, tint) {
  const w = text.length * 7.4 + 22;
  d.rect(x, y - 14, w, 28, { fill: tint, stroke: color, sw: 1.3, rx: 14 });
  d.text(x + w / 2, y + 4.5, text, { size: 12, weight: 700, fill: color, anchor: 'middle', cls: 'pill' });
  return x + w;
}

export default function build() {
  const d = new Diagram({
    name: 'dual-submit-rules',
    width: 1500,
    height: 1000,
    title: 'Dual submits · settled by rules, not by arrival order',
    subtitle: 'Intake answers every request alone. Seoul applies seven rules to Intake times, never to arrival order, so any arrival order gives the same result.',
    desc: 'Seven rule cards, then an example: a modified client sends a coin-toss stop and the next flip together; whichever reaches Seoul first, the flip counts and the stop is rejected.',
  });
  const W = 700;
  const L = 40;
  const R = 760;
  let yl = 104;
  let yr = 104;
  yl = rule(d, L, yl, W, 1, 'One ticket, one result', ['Opening a ticket twice, from any device, returns the same roll values.', 'Seoul keeps one order per player and ticket, whatever its request ID.'], C.sealed) + 14;
  yr = rule(d, R, yr, W, 2, 'Tickets open in turn', ['Only with the previous receipt, after the cooldown it carries.', 'Flip k+1 needs a won flip k; a roll after RPS or a coin toss needs the answer.'], C.sealed) + 14;
  yl = rule(d, L, yl, W, 3, 'The first opened ticket closes its decision point', ['A choice stamped after it, or unnamed and less than 1 s before it, is void.', 'Earlier choices stand. Once closed, a decision point stays closed.'], C.bad) + 14;
  yr = rule(d, R, yr, W, 4, 'Among the remaining choices, the earliest wins', ['Choices at one decision point are ordered by Intake time.', 'Every one was made before any result was shown.'], C.async) + 14;
  yl = rule(d, L, yl, W, 5, 'A roll names choices at its own decision point', ['It presents their receipts; Seoul applies them first.', 'A client can name only what it already submitted, only at this point.'], C.data) + 14;
  yr = rule(d, R, yr, W, 6, 'Commit on arrival, replay when late', ['No waiting window. A late order makes Seoul replay that player’s state,', 'reusing the shared values recorded the first time.'], C.data) + 14;
  yl = rule(d, L, yl, W, 7, 'Shared results stay final', ['A replay never reopens a land draw, a pool payout or the RPS move.', 'A shortfall it leaves is recorded as debt.'], C.muted) + 14;

  // Example: stop and flip sent together
  const ey = Math.max(yl, yr) + 20;
  d.rect(40, ey, 1420, 24, { fill: '#FCEBE9' });
  d.text(52, ey + 16.5, 'Example · coin toss at B25, flip 2 won (₩40,000 banked), a modified client sends Stop and Flip 3 together', { size: 12, weight: 700, cls: 'section' });

  const rows = [
    ['Stop reaches Seoul first', [['Stop at 2', C.async, '#FDF1E7'], ['Flip 3 · lost', C.sealed, '#FBF3E0']], 'Stop committed (+₩40,000), then Flip 3 arrives: rule 3 voids the stop; replay takes the ₩40,000 back.'],
    ['Flip reaches Seoul first', [['Flip 3 · lost', C.sealed, '#FBF3E0'], ['Stop at 2', C.async, '#FDF1E7']], 'Flip 3 committed, ladder lost; the stop arrives and is REJECTED: “you had already flipped”.'],
  ];
  rows.forEach(([label, chips, result], i) => {
    const y = ey + 64 + i * 64;
    d.text(52, y + 4, label, { size: 13, weight: 700 });
    let x = 260;
    chips.forEach(([t, color, tint], j) => {
      const r = chip(d, x, y, t, color, tint);
      if (j === 0) d.arrow([[r + 6, y], [r + 40, y]], { color: C.faint });
      x = r + 46;
    });
    d.text(x + 20, y + 4, result, { size: 12.5 });
  });
  const fy = ey + 64 + rows.length * 64;
  d.rect(40, fy - 10, 1420, 44, { fill: '#E6F4EA', rx: 8 });
  d.text(56, fy + 17, 'Same end state either way: flip 3 lost, ₩0 paid. Sending both is never better than sending the flip alone, and an honest client never sends both.', { size: 13, weight: 700, fill: C.good });
  d.height = fy + 60;
  return d;
}
