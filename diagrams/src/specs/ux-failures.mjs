import { C, Diagram, LANES, MSG, feed, storyboard } from '../lib.mjs';

// S10 · What the player sees when a part is down: Intake unreachable, Seoul unavailable,
// a slow relay. Nothing is opened without being queued; nothing queued is lost.
export default function build() {
  const d = new Diagram({
    name: 'ux-failures',
    width: 1500,
    height: 2200,
    title: 'S10 · When a part is down',
    subtitle: 'No reply from Intake means nothing was opened. Seoul down means rolls keep opening until the chain ends; the queue holds every order.',
    desc: 'Four phone screens and the calls behind three failures: Intake unreachable and a retry with the same request ID; Seoul unavailable while tickets keep opening at the edge and orders wait in the relay queue; Seoul back, the queue drains and a new chain arrives; and a slow relay that only delays confirmation.',
  });
  const bottom = storyboard(d, {
    y: 100,
    phoneH: 450,
    screens: [
      {
        step: 2,
        title: 'Intake unreachable',
        time: '+3 s',
        cash: '₩131,597',
        roll: 'roll',
        rollText: 'Retry roll',
        badge: 'Offline',
        strip: ['+2 Night food', '+6 Fire', '+7 Stock'],
        caption: ['Nothing opened, nothing queued.', 'Ticket 44 still sealed.'],
        draw(d, a) {
          feed.card(d, a, a.y, ['You won ₩5,000.'], { title: 'Rock-paper-scissors' });
        },
      },
      {
        step: 7,
        title: 'Seoul down, rolls go on',
        time: '+9 s',
        cash: '₩171,466',
        badge: 'Catching up',
        strip: ['Fire', '+5 Golden land', '+7 Land'],
        caption: ['44 night food, 45 fire: opened.', 'Orders wait in the relay queue.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['You earned ₩41,600.'], { title: 'Night food' });
          y = feed.dice(d, a, y, [1, 3], 'Moved 4');
          feed.card(d, a, y, ['1% of cash burned.', '−₩1,731'], { title: 'Fire' });
        },
      },
      {
        step: 9,
        title: 'Chain ends',
        time: '+12 s',
        cash: '₩171,466',
        roll: 'waiting',
        rollText: 'Catching up…',
        badge: 'Catching up',
        strip: ['Land', '+1 Wallet', '+3 Book'],
        caption: ['Ticket 46 was the last one.', 'The next roll needs Seoul.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [3, 4], 'Moved 7');
          y = feed.card(d, a, y, ['You reached B15.'], { title: 'Land' });
          feed.waiting(d, a, y, 'Toll or offer');
        },
      },
      {
        step: 13,
        title: 'Seoul back',
        time: '+40 s',
        cash: '₩171,466',
        strip: ['Land', '+1 Wallet', '+3 Book'],
        caption: ['Queue drained, all COMMITTED.', 'New ticket chain: roll open.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [3, 4], 'Moved 7');
          y = feed.card(d, a, y, ['An empty land.'], { title: 'Land' });
          feed.form(d, a, y, { title: 'Buy land', rows: [['PRICE', '₩4,000'], ['TOLL', '₩5,000']], button: 'Buy' });
        },
      },
    ],
    seq: {
      actors: [LANES.client, LANES.intake, LANES.relay, LANES.command, LANES.view, LANES.db],
      rows: [
        { section: 'A · Intake unreachable' },
        { from: 'client', to: 'intake', step: 1, label: 'TakeAction · ticket 44, request r44', ...MSG.bad, t: '0 s' },
        { at: 'client', step: 2, label: ['no reply in 3 s: nothing opened;', 'button shows Retry roll'], ...MSG.render, t: '+3 s' },
        { from: 'client', to: 'intake', step: 3, label: 'same request r44, same ticket', t: '+5 s' },
        { from: 'intake', to: 'relay', label: 'SendMessage · order 44', ...MSG.queued, t: '+5.04 s' },
        { from: 'intake', to: 'client', step: 4, label: 'opened 44; receipt 44', ...MSG.reply, t: '+5.06 s' },
        { section: 'B · Seoul unavailable' },
        { from: 'relay', to: 'command', step: 5, label: 'Invoke · order 44: fails', ...MSG.bad, t: '+5.1 s' },
        { at: 'relay', label: ['message back in the queue,', 'retried until Seoul accepts'], ...MSG.queued, t: '+5.1 s' },
        { from: 'client', to: 'intake', step: 6, label: 'TakeAction · ticket 45 + receipt 44', t: '+9 s' },
        { from: 'intake', to: 'client', step: 7, label: 'opened 45 (fire); receipt 45', ...MSG.reply, t: '+9.06 s' },
        { from: 'client', to: 'intake', step: 8, label: 'TakeAction · ticket 46 + receipt 45', t: '+12 s' },
        { at: 'client', step: 9, label: ['46 had no effect: chain over;', 'toll card waits, Catching up…'], ...MSG.render, t: '+12.06 s' },
        { from: 'client', to: 'view', label: 'GetOrderStatus · 44–46', ...MSG.bad, t: '+12.3 s' },
        { section: 'C · Seoul returns' },
        { from: 'relay', to: 'command', step: 10, label: 'Invoke · orders 44, 45, 46, any order', t: '+38 s' },
        { from: 'command', to: 'db', step: 11, label: 'commit each, by roll number', ...MSG.data, t: '+38.5 s' },
        { from: 'client', to: 'view', step: 12, label: 'GetOrderStatus · 44–46 (retry)', t: '+39.7 s' },
        { from: 'view', to: 'client', step: 13, label: 'COMMITTED 44–46; land offer; new chain', ...MSG.reply, t: '+40 s' },
        { at: 'client', label: ['clears the badge,', 'opens the roll button'], ...MSG.render, t: '+40 s' },
        { section: 'D · Slow relay, Seoul healthy' },
        { at: 'relay', label: ['backlog: commits arrive seconds late;', 'results already on screen'], ...MSG.queued, t: 'any' },
        { at: 'client', label: ['keeps opened results,', 'checks again when told'], ...MSG.render, t: 'any' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative; nothing is measured. Opened rolls never expire: the queue keeps them for up to 14 days and Seoul commits them whenever it can.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
