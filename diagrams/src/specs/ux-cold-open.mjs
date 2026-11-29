import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S1 · Opening the app. One call to Seoul fetches everything the client draws, plus a
// ticket chain it stores without being able to read it.
export default function build() {
  const d = new Diagram({
    name: 'ux-cold-open',
    width: 1500,
    height: 1400,
    title: 'S1 · Opening the app',
    subtitle: 'One game view from Seoul: everything to draw in clear and signed, plus the next rolls encrypted. The client stores the tickets unread.',
    desc: 'Two phone screens and the calls behind them: the app opens, asks the view handler in Seoul for a game view, receives a signed snapshot, offers, feed, activity summary and an encrypted ticket chain, and draws the board.',
  });
  const bottom = storyboard(d, {
    y: 100,
    screens: [
      {
        step: 0,
        title: 'App opens',
        time: '0 ms',
        cash: '₩—',
        roll: 'waiting',
        rollText: 'Loading…',
        strip: ['—'],
        caption: ['Nothing cached to trust yet.', 'Roll stays closed.'],
        draw(d, a) {
          feed.waiting(d, a, a.y, 'Game view', 'Loading from Seoul…');
        },
      },
      {
        step: 4,
        title: 'View drawn',
        time: '+320 ms',
        cash: '₩141,597',
        strip: ['+1 Fire', '+4 Lottery', '+6 Part-time'],
        caption: ['Feed, summary and offers in clear.', 'Tickets 41–45 stored, encrypted.'],
        draw(d, a) {
          let y = feed.banner(d, a, a.y, 'While you were away', { color: '#1E293B', border: '#60A5FA', sub: 'Mina paid you ₩10,000 toll.' });
          y = feed.mine(d, a, y, ['Moved 3', '1 + 2']);
          feed.card(d, a, y, ['Snack bought.', '+₩12,400'], { title: 'Night food' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.view, LANES.db],
      rows: [
        { section: 'Launch' },
        { at: 'client', label: ['shows the frame,', 'roll closed'], ...MSG.render, t: '0 ms' },
        { from: 'client', to: 'view', step: 1, label: 'GetGameView · no known revision', t: '+10 ms' },
        { section: 'Seoul builds the view' },
        { from: 'view', to: 'db', step: 2, label: ['settle any due draw, then read player,', 'board, feed, activity, roll values'], ...MSG.data, t: '+140 ms', tall: true },
        { at: 'view', icon: 'res-key', label: ['signs snapshot and offers,', 'encrypts tickets 41–45'], ...MSG.sealed, t: '+200 ms' },
        { from: 'view', to: 'client', step: 3, label: ['snapshot + offers (clear, signed) · feed · activity', 'summary (clear) · tickets 41–45 (encrypted)'], ...MSG.reply, t: '+300 ms', tall: true },
        { section: 'The client draws' },
        { at: 'client', step: 4, label: ['draws board, strip, feed,', 'summary once; opens the roll'], ...MSG.render, t: '+320 ms' },
        { at: 'client', icon: 'gen-ssl-padlock', label: ['keeps tickets 41–45 unread:', 'no key on the device'], ...MSG.sealed, t: '+320 ms' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  void art;
  return d;
}
