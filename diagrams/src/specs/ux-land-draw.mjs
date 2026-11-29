import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S4 · Buying an unowned land. Intake shows the pending spend from the signed offer, the player
// rolls on, and Seoul draws the land two seconds after the first entry.
export default function build() {
  const d = new Diagram({
    name: 'ux-land-draw',
    width: 1500,
    height: 2000,
    title: 'S4 · Buying land while rolling on',
    subtitle: 'The pending spend comes from the signed offer at the edge. The player keeps rolling; Seoul enters the order and draws once after the cutoff.',
    desc: 'Four phone screens and the calls behind them: a buy order is accepted by Intake with a pending spend, entered in Seoul with a hold, the player opens the next ticket naming the entry, and the draw after the two-second cutoff returns WON or LOST.',
  });
  const bottom = storyboard(d, {
    y: 100,
    screens: [
      {
        step: 0,
        title: 'Offer',
        time: '0 s',
        cash: '₩101,607',
        strip: ['Land', '+1 Coin toss', '+4 Part-time'],
        caption: ['Signed offer: ₩7,000,', 'toll ₩10,000. Roll stays open.'],
        draw(d, a) {
          feed.form(d, a, a.y, { title: 'Buy land', rows: [['PRICE', '₩7,000'], ['TOLL', '₩10,000'], ['YOURS FOR', '5 min']], field: ['LAND NAME', 'Harbor'], button: 'Buy' });
        },
      },
      {
        step: 3,
        title: 'Submitted',
        time: '+0.06 s',
        cash: '₩101,607',
        pending: '−₩7,000 pending',
        strip: ['Land', '+1 Coin toss', '+4 Part-time'],
        caption: ['Pending spend from the edge.', 'Nothing has moved yet.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['Nobody owns it.'], { title: 'Land', art: art('land2') });
          y = feed.mine(d, a, y, ['Buy land', 'Harbor']);
          feed.banner(d, a, y, 'Order submitted', { color: '#422006', border: '#F59E0B', sub: 'You can keep rolling.' });
        },
      },
      {
        step: 8,
        title: 'Rolled on',
        time: '+2.06 s',
        cash: '₩141,597',
        pending: '−₩7,000 pending',
        strip: ['+1 Land', '+2 Wallet', '+3 Pool'],
        caption: ['The entry does not change', 'this roll: effect shown at once.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [3, 1], 'Moved 4');
          feed.card(d, a, y, ['A shift at the shop.', '+₩39,990'], { title: 'Part-time work' });
        },
      },
      {
        step: 11,
        title: 'Result',
        time: '+2.8 s',
        cash: '₩134,597',
        strip: ['+1 Land', '+2 Wallet', '+3 Pool'],
        caption: ['WON shown once. If LOST:', 'hold released, no charge.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['A shift at the shop.', '+₩39,990'], { title: 'Part-time work' });
          y = feed.banner(d, a, y, 'You bought Harbor!', { sub: '₩7,000 paid. Yours for 5 min.' });
          d.text(a.x + a.w / 2, y + 14, 'or, if LOST', { size: 11, fill: C.uiDim, anchor: 'middle', cls: 'ui' });
          feed.banner(d, a, y + 26, 'Another player bought Harbor.', { color: '#27272A', border: '#71717A', sub: 'Your ₩7,000 hold was released.' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db],
      rows: [
        { section: 'Buy · a choice, sent through the edge' },
        { from: 'client', to: 'intake', step: 1, label: ['TakeAction · signed buy offer,', '"Harbor", request 783'], t: '0 s', tall: true },
        { at: 'intake', label: ['checks signature and name;', 'pending spend = ₩7,000'], t: '+0.02 s' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 783', ...MSG.queued, t: '+0.035 s' },
        { from: 'intake', to: 'client', step: 3, label: ['SUBMITTED · receipt 783,', 'pending −₩7,000'], ...MSG.reply, t: '+0.06 s', tall: true },
        { at: 'client', label: ['pending spend in the header,', '"Order submitted"'], ...MSG.render, t: '+0.06 s' },
        { from: 'relay', to: 'command', step: 4, label: 'Invoke · order 783', t: '+0.09 s' },
        { from: 'command', to: 'db', step: 5, label: ['ENTERED: entry + ₩7,000 hold;', 'first entry: cutoff in 2 s'], ...MSG.data, t: '+0.3 s', tall: true },
        { section: 'Keep rolling · the roll names the entry' },
        { from: 'client', to: 'intake', step: 6, label: ['TakeAction · ticket 43 +', 'receipt 42 + receipt 783'], t: '+2.0 s', tall: true },
        { at: 'intake', label: ['783 is earlier and named;', 'a land entry keeps the effect'], t: '+2.02 s' },
        { from: 'intake', to: 'relay', step: 7, label: 'SendMessage · order 43', ...MSG.queued, t: '+2.035 s' },
        { from: 'intake', to: 'client', step: 8, label: ['opened: 3 + 1 → B14,', '+₩39,990; receipt 43'], ...MSG.reply, t: '+2.06 s', tall: true },
        { at: 'client', label: ['part-time card; pending', 'spend stays in the header'], ...MSG.render, t: '+2.06 s' },
        { section: 'The draw · after the cutoff' },
        { from: 'client', to: 'view', step: 9, label: 'GetOrderStatus · 783', t: '+2.4 s' },
        { from: 'view', to: 'db', step: 10, label: ['cutoff passed: lock the sale,', 'draw once, settle every entrant'], ...MSG.data, t: '+2.6 s', tall: true },
        { from: 'view', to: 'client', step: 11, label: ['WON · charged ₩7,000, owned', 'for 5 min from the cutoff'], ...MSG.reply, t: '+2.8 s', tall: true },
        { at: 'client', label: ['drops the pending spend,', 'shows the result once'], ...MSG.render, t: '+2.8 s' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
