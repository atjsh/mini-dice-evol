import { C, Diagram, art, feed, phone } from '../lib.mjs';

/** A source of data: icon, name, where it comes from, what it carries. */
function source(d, x, y, { icon, name, from, items, color }) {
  d.rect(x, y, 330, 34 + items.length * 18 + 16, { fill: C.paper, stroke: color, sw: 1.4, rx: 10, box: true });
  d.icon(icon, x + 12, y + 10, 28);
  d.text(x + 50, y + 24, name, { size: 14, weight: 700 });
  d.text(x + 50, y + 40, from, { size: 12, fill: C.muted });
  items.forEach((l, i) => d.text(x + 50, y + 62 + i * 18, l, { size: 12.5, fill: C.ink }));
  return { x, y, r: x + 330, cy: y + 24 };
}

/** One layer of the client's store. */
function layer(d, x, y, w, { name, holds, tint, stroke, icon }) {
  d.rect(x, y, w, 76, { fill: tint, stroke, sw: 1.4, rx: 10, box: true });
  if (icon) d.icon(icon, x + 12, y + 12, 22);
  d.text(x + (icon ? 42 : 14), y + 28, name, { size: 14, weight: 700 });
  holds.forEach((l, i) => d.text(x + 14, y + 50 + i * 16, l, { size: 12, fill: C.muted }));
  return { x, y, r: x + w, cy: y + 38, b: y + 76 };
}

export default function build() {
  const d = new Diagram({
    name: 'client-pipeline',
    width: 1500,
    height: 1000,
    title: 'Client · what it keeps and what it draws',
    subtitle: 'The screen is confirmed state plus what the player has opened or submitted since. Seoul’s answers peel the upper layers away.',
    desc: 'Three sources feed the client store: the game view from Seoul, Intake replies, and order results from Seoul. The store keeps sealed tickets and three layers: confirmed, opened but not confirmed, and pending choices. The phone draws all three; a table says when each layer is dropped.',
  });

  // Sources
  const s1 = source(d, 40, 110, { icon: 'lambda', name: 'Game view', from: 'GetGameView · Seoul', color: C.data, items: ['snapshot and offers (signed)', 'feed items, activity summary', 'ticket chain (encrypted)'] });
  const s2 = source(d, 40, 290, { icon: 'lambda', name: 'Intake reply', from: 'TakeAction · edge', color: C.sealed, items: ['opened roll or flip', 'receipt (signed)', 'pending change'] });
  const s3 = source(d, 40, 470, { icon: 'lambda', name: 'Order results', from: 'GetOrderStatus or next view · Seoul', color: C.good, items: ['COMMITTED, WON, LOST', 'REJECTED with reason, EXPIRED', 'corrected amounts'] });

  // Store
  const SX = 470;
  const SW = 470;
  d.group(SX - 20, 100, SW + 40, 510, { kind: 'plain', label: 'Client store', sub: 'per player, survives restarts' });
  const tk = layer(d, SX, 140, SW, { name: 'Tickets', holds: ['encrypted, cannot be read; one is spent per tap', 'refill requested when one is left'], tint: '#2A24180F', stroke: C.sealed, icon: 'gen-ssl-padlock' });
  const l3 = layer(d, SX, 270, SW, { name: '3 · Pending choices', holds: ['trades, land entries, stops, RPS moves by order ID', 'shown as pending spend or held cash'], tint: '#FDF1E7', stroke: C.async });
  const l2 = layer(d, SX, 360, SW, { name: '2 · Opened, not yet confirmed', holds: ['each opened roll or flip by number, with its receipt', 'drawn as final; Seoul may correct an amount'], tint: '#FBF3E0', stroke: C.sealed });
  const l1 = layer(d, SX, 450, SW, { name: '1 · Confirmed', holds: ['the newest snapshot Seoul signed, its revision', 'never rolled back by the client'], tint: '#E8F1FB', stroke: C.data });
  d.text(SX, 560, 'drawn = 1 + 2 + 3', { size: 15, weight: 700, fill: C.client });
  d.text(SX, 582, 'cash shown = confirmed cash + opened effects − pending spend', { size: 12.5, fill: C.muted });

  // Source → store
  d.arrow([[s1.r, s1.cy], [400, s1.cy], [400, l1.cy - 14], [SX - 4, l1.cy - 14]], { color: C.data, step: 1, labelAt: [400, 230] });
  d.arrow([[s1.r, s1.cy + 14], [420, s1.cy + 14], [420, tk.cy], [SX - 4, tk.cy]], { color: C.sealed });
  d.arrow([[s2.r, s2.cy], [SX - 4, s2.cy]], { color: C.async });
  d.arrow([[s2.r, s2.cy + 40], [430, s2.cy + 40], [430, l2.cy], [SX - 4, l2.cy]], { color: C.sealed, step: 2, labelAt: [430, s2.cy + 62] });
  d.arrow([[s3.r, s3.cy], [440, s3.cy], [440, l1.cy + 14], [SX - 4, l1.cy + 14]], { color: C.good, step: 3, labelAt: [440, 500] });

  // Phone
  phone(d, 1110, 110, 300, 520, {
    cash: '₩137,218',
    pending: '−₩7,000 pending',
    strip: ['Land', '+1 Night food', '+3 Pool'],
    draw(d, a) {
      let y = feed.dice(d, a, a.y, [2, 2], 'Moved 4');
      y = feed.card(d, a, y, ['3% of cash burned.', '−₩4,379'], { title: 'Fire', art: art('fire') });
      y = feed.dice(d, a, y, [1, 1], 'Moved 2');
      y = feed.card(d, a, y, ['Buy order sent.'], { title: 'Land', art: art('land2') });
      feed.waiting(d, a, y, 'Draw for Harbor');
    },
  });
  d.arrow([[SX + SW + 26, 400], [1100, 400]], { color: C.client, step: 4, at: 0.5, label: 'draw' });

  // When layers drop
  const ty = 690;
  d.rect(40, ty, 1420, 24, { fill: '#EEF2F6' });
  d.text(52, ty + 16.5, 'When each piece leaves the store', { size: 12, weight: 700, cls: 'section' });
  const rules = [
    ['Ticket', 'Removed once Intake returns it opened. A failed send keeps it, and the retry sends the same ticket.', C.sealed],
    ['Opened roll n', 'Dropped once a game view’s confirmed revision includes roll n. If Seoul’s amount differs, the feed shows the correction.', C.sealed],
    ['Pending choice', 'Dropped on COMMITTED, WON, LOST, REJECTED or EXPIRED. A rejection shows its reason once.', C.async],
    ['Confirmed', 'Replaced by any newer revision from Seoul. An older revision arriving late is ignored.', C.data],
  ];
  rules.forEach(([k, v, color], i) => {
    const yy = ty + 52 + i * 30;
    d.add(`<circle cx="58" cy="${yy - 4}" r="6" fill="${color}"/>`);
    d.text(74, yy, k, { size: 13, weight: 700 });
    d.text(220, yy, v, { size: 13 });
  });
  d.height = ty + 52 + rules.length * 30 + 10;
  return d;
}
