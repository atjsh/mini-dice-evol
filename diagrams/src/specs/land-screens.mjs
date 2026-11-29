import { C, Diagram, art, feed, phone } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'land-screens',
    width: 1650,
    height: 900,
    title: 'Buying land · what the player sees',
    subtitle: 'Four moments of one order. The player never waits on the primary; the result arrives while they play on.',
    desc: 'Phone screens for the land draw: offer, submitted, entered while the player rolls on, and the won or lost result.',
  });
  const W = 300;
  const H = 590;
  const Y = 110;
  const xs = [70, 465, 860, 1255];

  // 1 ── Offer
  phone(d, xs[0], Y, W, H, {
    cash: '₩101,607',
    strip: ['Land', 'Coin toss', 'Lottery', 'Golden land'],
    draw(d, a) {
      let y = feed.mine(d, a, a.y, ['Moved 8', '5 + 3']);
      y = feed.card(d, a, y, ['You reached an empty land.'], { title: 'Land', art: art('land2') });
      feed.form(d, a, y, { title: 'Buy land', rows: [['PRICE', '₩7,000'], ['TOLL', '₩10,000'], ['YOURS FOR', '5 min']], field: ['LAND NAME', 'Harbor'], button: 'Buy' });
    },
  });

  // 2 ── Submitted
  phone(d, xs[1], Y, W, H, {
    cash: '₩101,607',
    pending: '−₩7,000 pending',
    strip: ['Land', 'Coin toss', 'Lottery', 'Golden land'],
    draw(d, a) {
      let y = feed.card(d, a, a.y, ['You reached an empty land.'], { title: 'Land', art: art('land2') });
      y = feed.form(d, a, y, { title: 'Buy land', done: 'Sent.' });
      y = feed.mine(d, a, y, ['Buy land', 'Harbor']);
      feed.banner(d, a, y, 'Order submitted', { color: '#422006', border: '#F59E0B', sub: 'You can keep rolling.' });
    },
  });

  // 3 ── Entered, player rolls on
  phone(d, xs[2], Y, W, H, {
    cash: '₩141,597',
    pending: '₩7,000 held',
    strip: ['Part-time work', 'Land', 'Wallet', 'Donation'],
    draw(d, a) {
      let y = feed.banner(d, a, a.y, 'Order submitted', { color: '#422006', border: '#F59E0B', sub: 'You can keep rolling.' });
      y = feed.mine(d, a, y, ['Moved 4', '1 + 3']);
      y = feed.card(d, a, y, ['A shift at the shop.'], { title: 'Part-time work' });
      feed.card(d, a, y, ['You earned ₩39,990.'], { title: 'Paid' });
    },
  });

  // 4 ── Result
  phone(d, xs[3], Y, W, H, {
    cash: '₩134,597',
    strip: ['Part-time work', 'Land', 'Wallet', 'Donation'],
    draw(d, a) {
      let y = feed.card(d, a, a.y, ['You earned ₩39,990.'], { title: 'Paid' });
      y = feed.banner(d, a, y, 'You bought Harbor!', { sub: '₩7,000 paid. Tolls are yours for 5 min.' });
      d.text(a.x + a.w / 2, y + 16, 'or, if the draw goes the other way', { size: 11, fill: C.uiDim, anchor: 'middle', cls: 'ui' });
      feed.banner(d, a, y + 30, 'Another player bought Harbor.', { color: '#27272A', border: '#71717A', sub: 'Your ₩7,000 hold was released.' });
    },
  });

  // ── Captions: state, who answered, example timing ───────────────────────────
  const cy = Y + H + 34;
  const caps = [
    ['OFFER', C.ink, 'lambda', 'Primary', 'sends the offer in the game view', 'tap'],
    ['SUBMITTED', C.async, 'lambda', 'Intake', 'queues the order, returns a receipt', '+0.06 s'],
    ['ENTERED', C.data, 'tech/postgresql', 'Primary', 'records the entry and the hold', '+0.5 s'],
    ['WON or LOST', C.good, 'tech/postgresql', 'Primary', 'draws once after the cutoff', '≈ +3 s'],
  ];
  caps.forEach(([state, color, icon, who, what, when], i) => {
    const cx = xs[i] + W / 2;
    d.step(i + 1, xs[i] + 14, cy + 12, color);
    d.pill(xs[i] + 34, cy, state, { fill: color });
    d.text(xs[i] + W, cy + 16, when, { size: 12, weight: 600, fill: C.muted, anchor: 'end' });
    d.icon(icon, xs[i], cy + 40, 36);
    d.text(xs[i] + 48, cy + 55, who, { size: 13, weight: 700 });
    d.text(xs[i] + 48, cy + 72, what, { size: 12, fill: C.muted });
    if (i < 3) d.arrow([[xs[i] + W + 22, Y + H / 2], [xs[i + 1] - 22, Y + H / 2]], { color: C.faint });
    void cx;
  });
  d.text(40, 880, 'Screens follow the v1 layout. Times are illustrative, measured from the tap; nothing is measured.', { size: 12, fill: C.muted });

  return d;
}
