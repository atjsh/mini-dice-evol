import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S2 · Three rolls through stops that touch only the player's own state. Each roll is opened
// at the edge; Seoul commits behind it and refills the chain in the background.
export default function build() {
  const d = new Diagram({
    name: 'ux-own-stops',
    width: 1500,
    height: 2000,
    title: 'S2 · Rolling through the player’s own stops',
    subtitle: 'Each tap is answered at the edge with dice and effect. Seoul commits behind the player and tops up the chain before it runs out.',
    desc: 'Four phone screens and the calls behind them: tickets 41, 42 and 43 are opened by Intake one at a time, each needing the previous receipt and the 2-second cooldown; orders reach Seoul through the relay; a background game view refills the chain.',
  });
  const bottom = storyboard(d, {
    y: 100,
    screens: [
      {
        step: 0,
        title: 'On B4',
        time: '0 s',
        cash: '₩150,000',
        strip: ['+1 Pool', '+4 Fire', '+5 Stock'],
        caption: ['Holds tickets 41–43,', 'encrypted.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [1, 2], 'Moved 3');
          feed.card(d, a, y, ['Snack bought.', '+₩12,400'], { title: 'Night food' });
        },
      },
      {
        step: 3,
        title: 'Roll 41',
        time: '+0.06 s',
        cash: '₩147,000',
        roll: 'waiting',
        rollText: 'Ready in 2 s',
        strip: ['+1 Stock', '+2 Land', '+4 Lottery'],
        caption: ['Fire result at once.', 'Cooldown counts down.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [1, 3], 'Moved 4');
          feed.card(d, a, y, ['2% of cash burned.', '−₩3,000'], { title: 'Fire', art: art('fire') });
        },
      },
      {
        step: 6,
        title: 'Roll 42',
        time: '+2.16 s',
        cash: '₩195,200',
        roll: 'waiting',
        rollText: 'Ready in 2 s',
        strip: ['+1 Golden land', '+2 Part-time'],
        caption: ['One ticket left: the client', 'asks Seoul for more.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [3, 1], 'Moved 4');
          feed.card(d, a, y, ['You won the draw.', '+₩48,200'], { title: 'Lottery' });
        },
      },
      {
        step: 10,
        title: 'Roll 43',
        time: '+4.26 s',
        cash: '₩235,190',
        roll: 'waiting',
        rollText: 'Ready in 2 s',
        strip: ['+1 Land', '+2 Wallet', '+3 Pool'],
        caption: ['Tickets 44–48 already', 'arrived: no pause.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [1, 1], 'Moved 2');
          feed.card(d, a, y, ['A shift at the shop.', '+₩39,990'], { title: 'Part-time work' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view],
      rows: [
        { section: 'Roll 41 · B4 → B8 fire' },
        { from: 'client', to: 'intake', step: 1, label: 'TakeAction · ticket 41 + receipt 40', t: '0 s' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 41', ...MSG.queued, t: '+0.035 s' },
        { from: 'intake', to: 'client', step: 3, label: ['opened: 1 + 3 → B8, −₩3,000;', 'receipt 41'], ...MSG.reply, t: '+0.06 s', tall: true },
        { at: 'client', label: ['dice, token, fire card,', 'cash; 2 s cooldown starts'], ...MSG.render, t: '+0.06 s' },
        { from: 'relay', to: 'command', step: 4, label: 'Invoke · order 41', t: '+0.09 s' },
        { at: 'command', label: 'commits roll 41: COMMITTED', ...MSG.data, t: '+0.3 s' },
        { section: 'Roll 42 · B8 → B12 lottery' },
        { from: 'client', to: 'intake', step: 5, label: 'TakeAction · ticket 42 + receipt 41', t: '+2.1 s' },
        { at: 'intake', label: ['receipt 41 is signed and', '2 s old: may open'], t: '+2.12 s' },
        { from: 'intake', to: 'client', step: 6, label: ['opened: 3 + 1 → B12, +₩48,200;', 'receipt 42'], ...MSG.reply, t: '+2.16 s', tall: true },
        { at: 'client', label: ['lottery card; one ticket', 'left, so refill now'], ...MSG.render, t: '+2.16 s' },
        { from: 'client', to: 'view', step: 7, label: 'GetGameView · known revision, receipts', t: '+2.17 s' },
        { from: 'view', to: 'client', step: 8, label: ['tickets 44–48 (encrypted),', 'same roll values as before'], ...MSG.reply, t: '+2.45 s', tall: true },
        { at: 'client', icon: 'gen-ssl-padlock', label: 'stores tickets 44–48 unread', ...MSG.sealed, t: '+2.45 s' },
        { section: 'Roll 43 · B12 → B14 part-time' },
        { from: 'client', to: 'intake', step: 9, label: 'TakeAction · ticket 43 + receipt 42', t: '+4.2 s' },
        { from: 'intake', to: 'client', step: 10, label: ['opened: 1 + 1 → B14, +₩39,990;', 'receipt 43'], ...MSG.reply, t: '+4.26 s', tall: true },
        { at: 'relay', label: ['orders 42 and 43 reach Seoul', 'the same way as 41'], ...MSG.queued, t: '+4.3 s' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
