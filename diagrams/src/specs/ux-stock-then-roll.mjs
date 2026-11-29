import { C, Diagram, LANES, MSG, feed, storyboard } from '../lib.mjs';

// S5 · A trade at the stock stop, then a roll. The roll names the trade, so its ticket opens
// with dice and destination only: the effect depended on holding no shares.
export default function build() {
  const d = new Diagram({
    name: 'ux-stock-then-roll',
    width: 1500,
    height: 2000,
    title: 'S5 · Buying stock, then rolling',
    subtitle: 'The trade shows at once from the signed offer. The next roll names it, so the edge reveals dice and destination only; the effect follows from Seoul.',
    desc: 'Four phone screens and the calls behind them: a stock purchase is accepted by Intake with a pending change, the next roll presents the trade receipt and opens without its effect, and Seoul applies the trade then the roll and returns the effect.',
  });
  const bottom = storyboard(d, {
    y: 100,
    screens: [
      {
        step: 0,
        title: 'Stock offer',
        time: '0 s',
        cash: '₩180,000',
        strip: ['Stock', '+1 Land', '+3 Lottery'],
        caption: ['Signed offer at your own', 'price; at most 36 shares.'],
        draw(d, a) {
          feed.form(d, a, a.y, { title: 'Buy MIDI', rows: [['PRICE', '₩5,000'], ['MAX', '36'], ['DOUBLE UP', '+₩110'], ['DOUBLE DOWN', '−₩100']], field: ['QUANTITY', '10'], button: 'Buy' });
        },
      },
      {
        step: 3,
        title: 'Trade submitted',
        time: '+0.06 s',
        cash: '₩180,000',
        pending: '−₩50,000 pending',
        strip: ['Stock', '+1 Land', '+3 Lottery'],
        caption: ['Pending: −₩50,000, +10 MIDI.', 'No cooldown after a trade.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Buy MIDI', '10 shares']);
          feed.banner(d, a, y, 'Order submitted', { color: '#422006', border: '#F59E0B', sub: '10 MIDI at ₩5,000.' });
        },
      },
      {
        step: 7,
        title: 'Rolled',
        time: '+0.86 s',
        cash: '₩180,000',
        pending: '−₩50,000 pending',
        strip: ['+1 Speeding', '+2 Boom time', '+3 Crash'],
        caption: ['Dice and landing at once;', 'the effects wait on Seoul.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [6, 6], 'Moved 12');
          y = feed.waiting(d, a, y, 'Double');
          feed.waiting(d, a, y, 'Allowance');
        },
      },
      {
        step: 11,
        title: 'Seoul answers',
        time: '+1.4 s',
        cash: '₩192,400',
        strip: ['+1 Speeding', '+2 Boom time', '+3 Crash'],
        caption: ['Trade COMMITTED, then roll 44:', 'price ₩5,110, +₩62,400.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [6, 6], 'Moved 12');
          y = feed.card(d, a, y, ['MIDI rose ₩110.', 'Now ₩5,110.'], { title: 'Double' });
          feed.card(d, a, y, ['Pocket money.', '+₩62,400'], { title: 'Allowance' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db],
      rows: [
        { section: 'Trade · a choice at B9' },
        { from: 'client', to: 'intake', step: 1, label: ['TakeAction · signed stock offer,', '10 shares, request 790'], t: '0 s', tall: true },
        { at: 'intake', label: ['10 × ₩5,000 ≤ cash in the', 'signed snapshot: accept'], t: '+0.02 s' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 790', ...MSG.queued, t: '+0.035 s' },
        { from: 'intake', to: 'client', step: 3, label: ['SUBMITTED · receipt 790,', '−₩50,000, +10 MIDI'], ...MSG.reply, t: '+0.06 s', tall: true },
        { at: 'client', label: ['pending change in header', 'and holdings'], ...MSG.render, t: '+0.06 s' },
        { section: 'Roll · names the trade' },
        { from: 'client', to: 'intake', step: 4, label: ['TakeAction · ticket 44 +', 'receipt 43 + receipt 790'], t: '+0.8 s', tall: true },
        { at: 'intake', icon: 'res-key', label: ['790 named: opens dice', 'and destination only'], ...MSG.sealed, t: '+0.82 s' },
        { from: 'intake', to: 'relay', step: 5, label: 'SendMessage · order 44', ...MSG.queued, t: '+0.835 s' },
        { from: 'intake', to: 'client', step: 6, label: ['opened: 6 + 6 → B21,', 'no effect; receipt 44'], ...MSG.reply, t: '+0.86 s', tall: true },
        { at: 'client', step: 7, label: ['dice, token; double and', 'allowance cards waiting'], ...MSG.render, t: '+0.86 s' },
        { section: 'Seoul · trade first, then the roll' },
        { from: 'relay', to: 'command', step: 8, label: 'Invoke · orders 790, 44', t: '+0.9 s' },
        { from: 'command', to: 'db', step: 9, label: ['trade COMMITTED; roll 44 applied', 'after it: +₩110, +₩62,400'], ...MSG.data, t: '+1.1 s', tall: true },
        { from: 'client', to: 'view', step: 10, label: 'GetOrderStatus · 44', t: '+1.15 s' },
        { from: 'view', to: 'client', step: 11, label: ['COMMITTED: effects,', 'new tickets'], ...MSG.reply, t: '+1.4 s', tall: true },
        { at: 'client', label: ['fills both cards, drops', 'the pending change'], ...MSG.render, t: '+1.4 s' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
