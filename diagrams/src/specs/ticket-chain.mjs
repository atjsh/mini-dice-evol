import { C, Diagram, art } from '../lib.mjs';

const CW = 360; // ticket card width
const CH = 290;

/** One roll ticket: what it is bound to (readable) and what it hides (encrypted). */
function ticket(d, x, y, { n, from, bound, inside, stopArt, ends }) {
  d.rect(x, y, CW, CH, { fill: C.paper, stroke: C.sealed, sw: 1.6, rx: 12, box: true });
  d.rect(x, y, CW, 40, { fill: '#FBF3E0', rx: 12 });
  d.rect(x, y + 28, CW, 12, { fill: '#FBF3E0' });
  d.icon('gen-ssl-padlock', x + 12, y + 8, 24);
  d.text(x + 44, y + 26, `Roll ticket ${n}`, { size: 15, weight: 700, fill: C.sealed });
  d.text(x + CW - 14, y + 26, from, { size: 12, weight: 600, fill: C.muted, anchor: 'end' });

  d.text(x + 16, y + 66, 'BOUND TO · readable, authenticated', { size: 10.5, weight: 700, fill: C.muted, spacing: 0.6 });
  bound.forEach((l, i) => d.text(x + 16, y + 86 + i * 17, l, { size: 12, fill: C.ink }));

  const iy = y + 86 + bound.length * 17 + 14;
  d.rect(x + 10, iy - 6, CW - 20, CH - (iy - y) - 4, { fill: '#2A2418', rx: 8 });
  d.text(x + 22, iy + 14, 'ENCRYPTED · only Intake opens it', { size: 10.5, weight: 700, fill: '#F5D48A', spacing: 0.6 });
  inside.forEach((l, i) => d.text(x + 22, iy + 36 + i * 18, l, { size: 12.5, weight: i === 0 ? 700 : 500, fill: i === inside.length - 1 && ends ? '#FCA5A5' : '#FDF6E3' }));
  if (stopArt) d.add(`<image href="${art(stopArt)}" x="${x + CW - 74}" y="${iy + 24}" width="52" height="52" preserveAspectRatio="xMidYMid slice"/>`);
}

export default function build() {
  const d = new Diagram({
    name: 'ticket-chain',
    width: 1500,
    height: 860,
    title: 'Ticket chain · the rolls one game view carries',
    subtitle: 'Seoul picks and encrypts the next rolls. Each opens only at Intake, only with the previous receipt, only after the cooldown.',
    desc: 'Three roll tickets from one game view. Each shows what it is bound to in clear and what it hides. Receipts link each ticket to the next; the chain ends at the first ticket without an effect.',
  });

  const Y = 150;
  const xs = [40, 570, 1100];
  d.node(70, 102, { icon: 'lambda', size: 32, label: '' });
  d.text(100, 124, 'View handler, Seoul · roll values stored per player and roll number, encrypted with the ticket key', { size: 13, weight: 600 });

  ticket(d, xs[0], Y, {
    n: 40,
    from: 'from B1',
    bound: ['player p-7 · roll 40', 'expires in 10 min', 'opens with receipt 39', 'key k3 · padded to one size'],
    inside: ['1 + 2 → B4 Night food', '+₩23,410', 'cooldown after: 2 s'],
    stopArt: null,
  });
  ticket(d, xs[1], Y, {
    n: 41,
    from: 'from B4',
    bound: ['player p-7 · roll 41', 'expires in 10 min', 'opens with receipt 40', 'key k3 · padded to one size'],
    inside: ['2 + 2 → B8 Fire', 'double: stock +₩110', 'fire: −3% of cash', 'assumes no trade at B4'],
    stopArt: 'fire',
  });
  ticket(d, xs[2], Y, {
    n: 42,
    from: 'from B8',
    bound: ['player p-7 · roll 42', 'expires in 10 min', 'opens with receipt 41', 'key k3 · padded to one size'],
    inside: ['1 + 1 → B10 Land', 'toll depends on the owner:', 'no effect inside', 'the chain ends here'],
    stopArt: 'land2',
    ends: true,
  });

  // Receipts link the tickets
  for (const [i, n] of [[0, 40], [1, 41]]) {
    const x1 = xs[i] + CW + 6;
    const x2 = xs[i + 1] - 6;
    const ym = Y + 145;
    d.arrow([[x1, ym], [x2, ym]], { color: C.ink });
    d.text((x1 + x2) / 2, ym - 26, `receipt ${n}`, { size: 12, weight: 700, anchor: 'middle' });
    d.text((x1 + x2) / 2, ym - 11, '+ 2 s', { size: 12, weight: 600, fill: C.muted, anchor: 'middle' });
  }

  // What happens after
  const by = Y + CH + 50;
  d.rect(40, by, 1420, 24, { fill: '#EEF2F6' });
  d.text(52, by + 16.5, 'Opening, one tap each', { size: 12, weight: 700, cls: 'section' });
  const steps = [
    ['1', 'Tap. The client sends ticket 40 to Intake in TakeAction.', C.ink],
    ['2', 'Intake writes the order to its Region’s queue, then decrypts and returns 1 + 2 → B4, +₩23,410 and receipt 40 (signed, with its time).', C.async],
    ['3', 'Receipt 40 carries the cooldown from ticket 40. Ticket 41 opens only with it, 2 s after it. A modified client cannot skip ahead or open faster.', C.sealed],
    ['4', 'Ticket 42 has no effect inside. Intake returns the dice and the landing; the toll and the next chain come from Seoul.', C.data],
    ['5', 'A roll order that names a trade at the stop it leaves opens without its effect: the effect assumed no trade.', C.muted],
  ];
  steps.forEach(([num, text, color], i) => {
    const yy = by + 54 + i * 34;
    d.step(num, 62, yy - 4, color);
    d.text(84, yy, text, { size: 13 });
  });
  d.height = by + 54 + steps.length * 34 + 10;
  return d;
}
