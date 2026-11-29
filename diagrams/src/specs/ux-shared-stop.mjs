import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S3 · A roll lands on another player's land. The dice come from the edge at once;
// the toll needs the land's current owner, so it comes from Seoul.
export default function build() {
  const d = new Diagram({
    name: 'ux-shared-stop',
    width: 1500,
    height: 1600,
    title: 'S3 · A roll lands on another player’s land',
    subtitle: 'Dice and the landing come from the edge. The toll needs the owner, so it waits on Seoul, and so does the next roll.',
    desc: 'Three phone screens and the calls behind them: the player holds a sealed ticket, Intake opens it on tap and queues the order through the relay, Seoul charges the toll, and the client fills in the toll card and receives the next ticket chain.',
  });
  const strip = ['+2 Land', '+3 Night food', '+5 Pool'];
  const bottom = storyboard(d, {
    y: 100,
    screens: [
      {
        step: 0,
        title: 'Before the tap',
        time: '0 ms',
        cash: '₩141,597',
        strip,
        caption: ['Holds ticket 42, encrypted.', 'Cannot tell where it lands.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [2, 2], 'Moved 4');
          y = feed.card(d, a, y, ['Your stock rose ₩110.'], { title: 'Double', art: art('stock') });
          feed.card(d, a, y, ['3% of cash burned.', '−₩4,379'], { title: 'Fire', art: art('fire') });
        },
      },
      {
        step: 3,
        title: 'Intake answers',
        time: '+60 ms',
        cash: '₩141,597',
        roll: 'waiting',
        strip: ['Land', '+1 Night food', '+3 Pool'],
        caption: ['Dice and landing at once.', 'Toll and next roll wait on Seoul.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [1, 1], 'Moved 2');
          y = feed.card(d, a, y, ['Harbor, owned by Mina.'], { title: 'Land', art: art('land2') });
          feed.waiting(d, a, y, 'Toll');
        },
      },
      {
        step: 7,
        title: 'Seoul answers',
        time: '+560 ms',
        cash: '₩131,597',
        strip: ['Land', '+1 Night food', '+3 Pool'],
        caption: ['Toll filled in, cash updated.', 'New tickets: roll is open again.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [1, 1], 'Moved 2');
          y = feed.card(d, a, y, ['Harbor, owned by Mina.'], { title: 'Land', art: art('land2') });
          feed.card(d, a, y, ['You paid Mina ₩10,000.'], { title: 'Toll' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db],
      rows: [
        { section: 'Before the tap' },
        { at: 'client', icon: 'gen-ssl-padlock', label: ['holds ticket 42 (encrypted)', 'and receipt 41'], ...MSG.sealed, t: '0 ms' },
        { section: 'Tap: the edge answers alone' },
        { from: 'client', to: 'intake', step: 1, label: 'TakeAction · ticket 42 + receipt 41', t: '0 ms' },
        { at: 'intake', label: ['checks receipt 41,', '2 s cooldown passed'], t: '+20 ms' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · order 42', ...MSG.queued, t: '+35 ms' },
        { at: 'intake', icon: 'res-key', label: 'opens ticket 42', ...MSG.sealed, t: '+40 ms' },
        { from: 'intake', to: 'client', step: 3, label: ['1 + 1 → B10 Harbor, no effect inside;', 'receipt 42; check after 250 ms'], ...MSG.reply, t: '+60 ms', tall: true },
        { at: 'client', label: ['draws dice, moves the token,', 'land card, toll card waiting'], ...MSG.render, t: '+60 ms' },
        { section: 'Seoul decides the toll' },
        { from: 'relay', to: 'command', step: 4, label: 'Invoke · order 42', t: '+90 ms' },
        { from: 'command', to: 'db', step: 5, label: ['toll ₩10,000 to Mina,', 'activity for Mina'], ...MSG.data, t: '+300 ms', tall: true },
        { section: 'The client collects the result' },
        { from: 'client', to: 'view', step: 6, label: 'GetOrderStatus · 42', t: '+310 ms' },
        { from: 'view', to: 'client', step: 7, label: ['committed: toll, cash,', 'next ticket chain'], ...MSG.reply, t: '+560 ms', tall: true },
        { at: 'client', label: ['fills the toll card,', 'opens the roll button'], ...MSG.render, t: '+560 ms' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative for a player in Europe; nothing is measured. Purple: what the client draws. Gold: encrypted tickets.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
