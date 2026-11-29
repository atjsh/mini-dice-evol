import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S6 · Coin toss on B25. Every flip is its own ticket, opened at the edge only when the guess
// is sent. The stop is a choice order that Seoul confirms.
export default function build() {
  const d = new Diagram({
    name: 'ux-coin-toss',
    width: 1500,
    height: 2200,
    title: 'S6 · Coin toss: each guess opens one flip at the edge',
    subtitle: 'The flips arrive sealed with the roll. A guess opens the next one at once; only the payout waits on Seoul.',
    desc: 'Four phone screens and the calls behind a coin toss on B25: the roll opens with eight sealed flip tickets, each guess opens one flip at Intake, the stop is a choice order, and Seoul confirms the payout.',
  });
  const strip = ['Coin toss', '+2 Land', '+3 Infinite toss'];
  const bottom = storyboard(d, {
    y: 100,
    phoneH: 480,
    screens: [
      {
        step: 3,
        title: 'Landed on B25',
        time: '+60 ms',
        cash: '₩131,597',
        roll: 'locked',
        strip,
        caption: ['Eight flip tickets, all sealed.', 'Roll locked until answered.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [4, 5], 'Moved 9');
          y = feed.card(d, a, y, ['Advanced coin toss.'], { title: 'Coin toss', art: art('minigameHard') });
          feed.form(d, a, y, { title: 'Guess', rows: [['BANKED', '₩0'], ['NEXT WIN', '₩20,000']], button: 'Heads · Tails' });
        },
      },
      {
        step: 9,
        title: 'Flip 2 won',
        time: '+3.1 s',
        cash: '₩131,597',
        roll: 'locked',
        strip,
        caption: ['Each flip opened at the edge', 'the moment the guess was sent.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Tails']);
          y = feed.card(d, a, y, ['Tails. You won.'], { title: 'Flip 2' });
          feed.form(d, a, y, { title: 'Flip again?', rows: [['BANKED', '₩40,000'], ['NEXT WIN', '₩80,000']], button: 'Flip · Stop' });
        },
      },
      {
        step: 11,
        title: 'Stopped',
        time: '+4.2 s',
        cash: '₩131,597',
        pending: '+₩40,000 pending',
        roll: 'waiting',
        strip,
        caption: ['Stop is a choice: SUBMITTED.', 'The chain ended at B25: the next', 'roll waits for new tickets.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Stop']);
          y = feed.form(d, a, y, { title: 'Flip again?', done: 'Sent.' });
          feed.banner(d, a, y, 'Taking ₩40,000', { color: '#422006', border: '#F59E0B', sub: 'Seoul will confirm.' });
        },
      },
      {
        step: 15,
        title: 'Seoul confirms',
        time: '+4.7 s',
        cash: '₩171,597',
        strip,
        caption: ['Stop COMMITTED: ₩40,000 paid.', 'New ticket chain: roll is open.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Stop']);
          feed.banner(d, a, y, 'You took ₩40,000', { sub: 'Two wins on the advanced toss.' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db],
      rows: [
        { section: 'The roll lands on B25' },
        { from: 'client', to: 'intake', step: 1, label: 'TakeAction · ticket 43 + receipt 42', t: '0 ms' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 43', ...MSG.queued, t: '+35 ms' },
        { from: 'intake', to: 'client', step: 3, label: ['4 + 5 → B25; flip tickets 1–8,', 'still sealed; receipt 43'], ...MSG.reply, t: '+60 ms', tall: true },
        { at: 'client', icon: 'gen-ssl-padlock', label: ['keeps flips 1–8 unread,', 'draws the guess card'], ...MSG.render, t: '+60 ms' },
        { section: 'Flip 1: needs receipt 43' },
        { from: 'client', to: 'intake', step: 4, label: 'TakeAction · flip 1 + receipt 43, heads', t: '+1.8 s' },
        { from: 'intake', to: 'relay', step: 5, label: 'SendMessage · flip 1', ...MSG.queued, t: '+1.84 s' },
        { at: 'intake', icon: 'res-key', label: 'opens flip 1: won', ...MSG.sealed, t: '+1.84 s' },
        { from: 'intake', to: 'client', step: 6, label: '₩20,000 banked; receipt f1', ...MSG.reply, t: '+1.86 s' },
        { section: 'Flip 2: needs receipt f1, and flip 1 won' },
        { from: 'client', to: 'intake', step: 7, label: 'TakeAction · flip 2 + receipt f1, tails', t: '+3.0 s' },
        { from: 'intake', to: 'relay', step: 8, label: 'SendMessage · flip 2', ...MSG.queued, t: '+3.04 s' },
        { from: 'intake', to: 'client', step: 9, label: '₩40,000 banked; receipt f2', ...MSG.reply, t: '+3.06 s' },
        { at: 'client', label: ['flip card, ladder', '₩40,000 → ₩80,000'], ...MSG.render, t: '+3.06 s' },
        { section: 'Stop: a choice order' },
        { from: 'client', to: 'intake', step: 10, label: 'TakeAction · stop + receipt f2', t: '+4.2 s' },
        { from: 'intake', to: 'client', step: 11, label: 'SUBMITTED · +₩40,000', ...MSG.reply, t: '+4.26 s' },
        { section: 'Seoul, in the background' },
        { from: 'relay', to: 'command', step: 12, label: 'Invoke · 43, flip 1, flip 2, stop', t: '+0.1–4.3 s' },
        { from: 'command', to: 'db', step: 13, label: ['ladder: two wins, stop at 2;', 'pay ₩40,000'], ...MSG.data, t: '+4.4 s', tall: true },
        { from: 'client', to: 'view', step: 14, label: 'GetOrderStatus · stop', t: '+4.5 s' },
        { from: 'view', to: 'client', step: 15, label: ['COMMITTED · cash,', 'next ticket chain'], ...MSG.reply, t: '+4.7 s', tall: true },
        { at: 'client', label: ['drops the pending change,', 'shows the payout once'], ...MSG.render, t: '+4.7 s' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
