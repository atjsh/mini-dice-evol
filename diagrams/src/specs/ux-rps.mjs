import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

/** The three move buttons of the rock-paper-scissors stop; `chosen` is drawn as sent. */
function moves(d, a, y, chosen) {
  const cw = a.w - 34;
  d.rect(a.x, y, cw, 78, { fill: C.uiPanel, rx: 14, stroke: '#52525B', sw: 1.2 });
  d.text(a.x + 14, y + 24, 'Choose a move', { size: 13, weight: 700, fill: C.uiText, cls: 'ui' });
  const bw = (cw - 28 - 16) / 3;
  ['Rock', 'Paper', 'Scissors'].forEach((m, i) => {
    const bx = a.x + 14 + i * (bw + 8);
    const on = m === chosen;
    d.rect(bx, y + 38, bw, 28, { fill: on ? '#334155' : C.uiBlue, rx: 8, stroke: on ? '#FBBF24' : 'none', sw: 1.4 });
    d.text(bx + bw / 2, y + 56.5, m, { size: 11.5, weight: 700, fill: C.uiText, anchor: 'middle', cls: 'ui' });
  });
  return y + 86;
}

// S7 · Rock-paper-scissors. The opponent is the last move any player sent, which only Seoul
// holds, so the result cannot be in a ticket.
export default function build() {
  const d = new Diagram({
    name: 'ux-rps',
    width: 1500,
    height: 1800,
    title: 'S7 · Rock-paper-scissors',
    subtitle: 'The opponent is the last move any player sent, so the result exists only in Seoul. The edge queues the move; the roll stays locked until the result.',
    desc: 'Three phone screens and the calls behind them: the player lands on B2 with the roll locked, sends a move through Intake and the relay, Seoul plays it against the last stored move and the client shows the win or loss.',
  });
  const strip = ['RPS', '+1 Land', '+2 Night food'];
  const bottom = storyboard(d, {
    y: 100,
    screens: [
      {
        step: 0,
        title: 'Landed on B2',
        time: '0 s',
        cash: '₩141,597',
        roll: 'locked',
        strip,
        caption: ['Roll locked until a move', 'is chosen.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['Win +₩5,000.', 'Lose −₩5,000.'], { title: 'RPS', art: art('rps') });
          moves(d, a, y, null);
        },
      },
      {
        step: 3,
        title: 'Move sent',
        time: '+0.06 s',
        cash: '₩141,597',
        roll: 'waiting',
        strip,
        caption: ['Nothing to open: the', 'result is not decided yet.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['Win +₩5,000.', 'Lose −₩5,000.'], { title: 'RPS', art: art('rps') });
          y = moves(d, a, y, 'Rock');
          feed.waiting(d, a, y, 'Opponent');
        },
      },
      {
        step: 7,
        title: 'Result',
        time: '+0.56 s',
        cash: '₩146,597',
        strip,
        caption: ['Won +₩5,000; lost −₩5,000; draw ₩0.', 'Roll open, new tickets.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Rock']);
          y = feed.card(d, a, y, ['Jun played scissors.', 'You won ₩5,000.'], { title: 'RPS', art: art('rps') });
          feed.banner(d, a, y, 'You won!', { sub: 'Your rock is now the move to beat.' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db],
      rows: [
        { section: 'Move · a choice through the edge' },
        { from: 'client', to: 'intake', step: 1, label: ['TakeAction · signed RPS', 'offer, rock, request 801'], t: '0 s', tall: true },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 801', ...MSG.queued, t: '+0.035 s' },
        { from: 'intake', to: 'client', step: 3, label: ['SUBMITTED · receipt 801,', 'nothing to open'], ...MSG.reply, t: '+0.06 s', tall: true },
        { at: 'client', label: ['marks rock as sent,', 'opponent card waiting'], ...MSG.render, t: '+0.06 s' },
        { section: 'Seoul plays the shared row' },
        { from: 'relay', to: 'command', step: 4, label: 'Invoke · order 801', t: '+0.09 s' },
        { from: 'command', to: 'db', step: 5, label: ['RPS row: Jun’s scissors', 'loses; store rock; +₩5,000'], ...MSG.data, t: '+0.3 s', tall: true },
        { section: 'The client collects the result' },
        { from: 'client', to: 'view', step: 6, label: 'GetOrderStatus · 801', t: '+0.31 s' },
        { from: 'view', to: 'client', step: 7, label: ['COMMITTED: won +₩5,000,', 'next ticket chain'], ...MSG.reply, t: '+0.56 s', tall: true },
        { at: 'client', label: ['result card, cash,', 'opens the roll (no cooldown)'], ...MSG.render, t: '+0.56 s' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
