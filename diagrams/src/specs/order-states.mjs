import { C, Diagram } from '../lib.mjs';

const BW = 190;
const BH = 84;

/** A state: rounded box with the state name in spaced caps and what the client shows beneath. */
function state(d, x, y, name, shows, { color, tint, ink = color }) {
  d.rect(x, y, BW, BH, { fill: tint, stroke: color, sw: 2, rx: 14 });
  d.text(x + BW / 2, y + 37, name, { size: 16, weight: 700, fill: ink, anchor: 'middle', spacing: 1.6, cls: 'state' });
  d.text(x + BW / 2, y + 59, shows, { size: 12, fill: C.muted, anchor: 'middle', cls: 'state-sub' });
  return { x, y, l: x, r: x + BW, t: y, b: y + BH, cx: x + BW / 2, cy: y + BH / 2 };
}

export default function build() {
  const d = new Diagram({
    name: 'order-states',
    width: 1500,
    height: 760,
    title: 'Order states · what an order can become',
    subtitle: 'Each box is a state and what the client shows for it. An opened ticket is never rejected and never expires.',
    desc: 'Two state machines. An opened roll or flip ticket goes from OPENED to COMMITTED. A choice goes from SUBMITTED to COMMITTED, or for land to ENTERED and then WON or LOST, or to REJECTED or EXPIRED.',
  });
  const lane = (y, label, icon) => {
    d.rect(40, y, 1420, 26, { fill: C.wash });
    d.icon(icon, 48, y + 3, 20);
    d.text(76, y + 18, label, { size: 13, weight: 700 });
  };

  // ── Tickets ────────────────────────────────────────────────────────────────
  lane(100, 'Opened ticket · roll or coin-toss flip', 'gen-ssl-padlock');
  const TY = 160;
  d.node(110, TY + 18, { icon: 'lambda', marks: ['node-alt', 'typescript'] });
  const op = state(d, 300, TY, 'OPENED', 'show the result now', { color: C.sealed, tint: '#FBF3E0' });
  const cm = state(d, 770, TY, 'COMMITTED', 'confirm quietly', { color: C.good, tint: '#E6F4EA' });
  d.arrow([[140, op.cy], [op.l - 4, op.cy]], { color: C.sealed, label: 'queued, then opened', at: 0.56 });
  d.arrow([[op.r + 2, op.cy], [cm.l - 4, cm.cy]], { color: C.data, label: 'Seoul applies the draw' });
  d.lines(cm.r + 24, cm.t + 30, ['Amount may change:', 'fire or a loss clipped at ₩0,', 'when other players moved cash first.'], { size: 12, fill: C.muted, lineHeight: 16 });

  // ── Choices ────────────────────────────────────────────────────────────────
  lane(262, 'Choice · trade, land entry, coin-toss stop, RPS move', 'gen-user');
  const Y = 420;
  d.node(110, Y + 18, { icon: 'lambda', marks: ['node-alt', 'typescript'] });
  const sub = state(d, 300, Y, 'SUBMITTED', 'show pending change', { color: C.async, tint: '#FDF1E7' });
  const ent = state(d, 770, Y, 'ENTERED', 'show the hold', { color: C.data, tint: '#E8F1FB' });
  const won = state(d, 1170, Y - 70, 'WON', 'show result once', { color: C.good, tint: '#E6F4EA' });
  const lost = state(d, 1170, Y + 70, 'LOST', 'show result once', { color: C.muted, tint: C.paper, ink: C.ink });
  const done = state(d, 770, Y - 120, 'COMMITTED', 'show result once', { color: C.good, tint: '#E6F4EA' });
  const rej = state(d, 150, Y + BH + 110, 'REJECTED', 'show the reason', { color: C.bad, tint: '#FCEBE9' });
  const exp = state(d, 450, Y + BH + 110, 'EXPIRED', 'show expiry', { color: C.bad, tint: '#FCEBE9' });

  d.arrow([[140, sub.cy], [sub.l - 4, sub.cy]], { color: C.async, label: 'Intake queued it', at: 0.56 });
  d.arrow([[sub.r + 2, sub.cy], [ent.l - 4, ent.cy]], { color: C.data, label: 'land: entry + hold' });
  d.arrow([[sub.cx, sub.t - 2], [sub.cx, done.cy], [done.l - 4, done.cy]], { color: C.data, label: 'trade, stop, RPS move', labelAt: [(sub.cx + done.l) / 2 + 30, done.cy] });
  const fork = 1128;
  d.arrow([[ent.r + 2, ent.cy], [fork, ent.cy], [fork, won.cy], [won.l - 4, won.cy]], { color: C.data });
  d.arrow([[ent.r + 2, ent.cy], [fork, ent.cy], [fork, lost.cy], [lost.l - 4, lost.cy]], { color: C.data });
  d.text(fork - 10, ent.cy - 10, 'draw after the cutoff', { size: 12, weight: 600, fill: C.data, anchor: 'end', cls: 'arrow-label' });

  const rx = sub.l + 34;
  d.arrow([[rx, sub.b + 2], [rx, rej.t - 4]], { color: C.bad });
  d.lines(rx - 14, sub.b + 34, ['an opened ticket beat it', 'an earlier choice won', 'sale closed · no cash'], { size: 12, weight: 600, fill: C.bad, anchor: 'end', lineHeight: 16, cls: 'arrow-label' });
  const ex = sub.r - 12;
  d.arrow([[ex, sub.b + 2], [ex, exp.t - 4]], { color: C.bad });
  d.lines(ex + 14, sub.b + 42, ['deadline passed before', 'Seoul applied it'], { size: 12, weight: 600, fill: C.bad, anchor: 'start', lineHeight: 16, cls: 'arrow-label' });

  d.height = rej.b + 30;
  return d;
}
