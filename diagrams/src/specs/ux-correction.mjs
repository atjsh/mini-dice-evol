import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S8 · An opened fire ticket showed an amount; another player's toll reached this player
// before Seoul committed the roll, so Seoul recomputes the same 3% on the new cash.
export default function build() {
  const d = new Diagram({
    name: 'ux-correction',
    width: 1500,
    height: 1800,
    title: 'S8 · A shown amount is corrected',
    subtitle: 'Fire takes a share of cash. If other players’ money arrives before the commit, Seoul applies the same roll values to the new cash.',
    desc: 'Three phone screens and the calls behind them: the edge opens a fire ticket showing minus 4,379 won, Mina pays this player a toll in Seoul first, and Seoul commits the fire as 3 percent of the new cash, minus 4,679 won, which the client shows as a correction.',
  });
  const strip = ['Fire', '+2 Stock', '+3 Land'];
  const other = { id: 'other', icon: 'gen-mobile-client', label: 'Mina', sub: 'another player' };
  const bottom = storyboard(d, {
    y: 100,
    phoneH: 460,
    screens: [
      {
        step: 0,
        title: 'Before the tap',
        time: '0 ms',
        cash: '₩145,976',
        strip: ['+4 Fire', '+6 Stock', '+7 Land'],
        caption: ['Holds ticket 41, encrypted.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [1, 3], 'Moved 4');
          feed.card(d, a, y, ['You earned ₩38,200.'], { title: 'Part-time work' });
        },
      },
      {
        step: 3,
        title: 'Intake answers',
        time: '+60 ms',
        cash: '₩141,597',
        strip,
        caption: ['Fire opened: 3% of ₩145,976.', 'Shown at once, final unless', 'money arrives before the commit.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [2, 2], 'Moved 4');
          feed.card(d, a, y, ['3% of cash burned.', '−₩4,379'], { title: 'Fire', art: art('fire') });
        },
      },
      {
        step: 8,
        title: 'Seoul answers',
        time: '+560 ms',
        cash: '₩151,297',
        strip,
        caption: ['Same 3%, on ₩155,976.', 'Correction and toll income', 'shown together, once.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [2, 2], 'Moved 4');
          y = feed.corrected(d, a, y, 'Fire', '−₩4,379', '−₩4,679', 'Mina’s toll arrived first.');
          feed.card(d, a, y, ['Mina paid ₩10,000 toll.'], { title: 'Toll income' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db, other],
      rows: [
        { section: 'The edge opens the fire ticket' },
        { from: 'client', to: 'intake', step: 1, label: 'TakeAction · ticket 41', t: '0 ms' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 41', ...MSG.queued, t: '+35 ms' },
        { from: 'intake', to: 'client', step: 3, label: ['2 + 2 → B8 fire, 3%;', '−₩4,379 on ₩145,976'], ...MSG.reply, t: '+60 ms', tall: true },
        { at: 'client', label: ['draws the fire card,', 'cash ₩141,597'], ...MSG.render, t: '+60 ms' },
        { section: 'Another player’s order reaches Seoul first' },
        { from: 'other', to: 'command', step: 4, label: ['Mina lands on your Harbor', '(through her own relay)'], t: '+120 ms', tall: true },
        { from: 'command', to: 'db', step: 5, label: ['toll +₩10,000 to you;', 'your cash ₩155,976'], ...MSG.data, t: '+150 ms', tall: true },
        { section: 'Seoul commits order 41 with the same roll values' },
        { from: 'relay', to: 'command', step: 6, label: 'Invoke · order 41', t: '+260 ms' },
        { from: 'command', to: 'db', step: 7, label: ['fire 3% of ₩155,976 = −₩4,679;', 'activity: amount corrected'], ...MSG.data, t: '+300 ms', tall: true },
        { section: 'The client collects the result' },
        { from: 'client', to: 'view', label: 'GetOrderStatus · 41', t: '+310 ms' },
        { from: 'view', to: 'client', step: 8, label: ['COMMITTED · fire −₩4,679,', 'toll income, next tickets'], ...MSG.reply, t: '+560 ms', tall: true },
        { at: 'client', label: ['strikes −₩4,379, shows −₩4,679,', 'cash ₩151,297'], ...MSG.render, t: '+560 ms' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Dice, move and fixed amounts never change; only a share of cash or a loss clipped at ₩0 can.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
