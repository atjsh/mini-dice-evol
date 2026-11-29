import { C, Diagram, LANES, MSG, art, feed, storyboard } from '../lib.mjs';

// S9 · One player, two devices holding the same game view. Device A rolls; device B, not yet
// synced, sends a buy on the land both were standing on, then rolls the same ticket.
export default function build() {
  const d = new Diagram({
    name: 'ux-two-devices',
    width: 1500,
    height: 2000,
    title: 'S9 · Two devices, one ticket',
    subtitle: 'The same ticket opens to the same roll on either device. A choice the roll did not name loses to it, whatever arrives first.',
    desc: 'Four phone screens across two devices of one player: device A opens ticket 42; device B sends a stale buy on the land it still shows, then opens the same ticket and gets the same roll; Seoul keeps one roll and rejects the buy.',
  });
  const devA = { ...LANES.client, id: 'a', label: 'Device A', sub: 'phone' };
  const devB = { ...LANES.client, id: 'b', label: 'Device B', sub: 'laptop, not yet synced' };
  const landForm = { title: 'Buy land', rows: [['PRICE', '₩4,000'], ['TOLL', '₩5,000']], button: 'Buy' };
  const bottom = storyboard(d, {
    y: 100,
    phoneH: 470,
    screens: [
      {
        step: 3,
        title: 'Device A rolls',
        time: '+60 ms',
        cash: '₩107,600',
        strip: ['Speeding', '+1 Stock up', '+2 Stock down'],
        caption: ['Ticket 42 opened on A.', 'Moved past the land.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [3, 4], 'Moved 7');
          feed.card(d, a, y, ['Caught speeding.', '−₩12,400'], { title: 'Speeding' });
        },
      },
      {
        step: 5,
        title: 'Device B buys',
        time: '+200 ms',
        cash: '₩120,000',
        pending: '−₩4,000 pending',
        strip: ['Land', '+3 Lottery', '+5 Dragon money'],
        caption: ['B still shows B15 and its', 'buy offer. SUBMITTED.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['An empty land.'], { title: 'Land', art: art('land4') });
          y = feed.form(d, a, y, { ...landForm, done: 'Sent.' });
          feed.mine(d, a, y, ['Buy land']);
        },
      },
      {
        step: 8,
        title: 'Device B rolls',
        time: '+600 ms',
        cash: '₩107,600',
        pending: '−₩4,000 pending',
        strip: ['Speeding', '+1 Stock up', '+2 Stock down'],
        caption: ['Same ticket, same roll values:', 'the roll A already saw.'],
        draw(d, a) {
          let y = feed.dice(d, a, a.y, [3, 4], 'Moved 7');
          feed.card(d, a, y, ['Caught speeding.', '−₩12,400'], { title: 'Speeding' });
        },
      },
      {
        step: 12,
        title: 'Both converge',
        time: '+950 ms',
        cash: '₩107,600',
        strip: ['Speeding', '+1 Stock up', '+2 Stock down'],
        caption: ['Buy REJECTED, hold dropped.', 'A and B show the same view.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['Caught speeding.', '−₩12,400'], { title: 'Speeding' });
          feed.banner(d, a, y, 'Buy not made', { color: '#450A0A', border: '#EF4444', sub: 'You had already rolled.' });
        },
      },
    ],
    seq: {
      actors: [devA, devB, LANES.intake, LANES.relay, LANES.command, LANES.view],
      rows: [
        { section: 'Both devices hold the same view' },
        { at: 'a', icon: 'gen-ssl-padlock', label: ['ticket 42, receipt 41,', 'buy offer for B15'], ...MSG.sealed, t: '0 ms' },
        { section: 'Device A rolls' },
        { from: 'a', to: 'intake', step: 1, label: 'TakeAction · ticket 42', t: '0 ms' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · roll 42, no names', ...MSG.queued, t: '+35 ms' },
        { from: 'intake', to: 'a', step: 3, label: '3 + 4 → B22, −₩12,400', ...MSG.reply, t: '+60 ms' },
        { section: 'Device B, not yet synced' },
        { from: 'b', to: 'intake', step: 4, label: 'TakeAction · buy B15, stale offer', t: '+180 ms' },
        { from: 'intake', to: 'b', step: 5, label: 'SUBMITTED; receipt b1', ...MSG.reply, t: '+200 ms' },
        { from: 'intake', to: 'relay', label: 'SendMessage · buy B15', ...MSG.queued, t: '+200 ms' },
        { from: 'b', to: 'intake', step: 6, label: 'TakeAction · ticket 42, names b1', t: '+580 ms' },
        { at: 'intake', icon: 'res-key', label: ['opens ticket 42 again:', 'the same roll values (rule 1)'], ...MSG.sealed, t: '+590 ms' },
        { from: 'intake', to: 'relay', step: 7, label: 'SendMessage · roll 42, names b1', ...MSG.queued, t: '+595 ms' },
        { from: 'intake', to: 'b', step: 8, label: '3 + 4 → B22, −₩12,400', ...MSG.reply, t: '+600 ms' },
        { section: 'Seoul: the same result in any arrival order' },
        { from: 'relay', to: 'command', step: 9, label: 'roll 42 from A, buy, roll 42 from B', t: '+100–700 ms' },
        { at: 'command', side: 'left', label: ['one order for ticket 42 (rule 1); the buy was', 'stamped after A opened it, so it is void (rule 3)'], t: '+700 ms' },
        { section: 'Both devices catch up' },
        { from: 'b', to: 'view', step: 10, label: 'GetOrderStatus · buy, roll 42', t: '+720 ms' },
        { from: 'view', to: 'b', step: 11, label: 'buy REJECTED; roll COMMITTED', ...MSG.reply, t: '+950 ms' },
        { at: 'b', step: 12, label: ['drops the pending −₩4,000,', 'shows why once'], ...MSG.render, t: '+950 ms' },
        { from: 'view', to: 'a', label: 'next view: the same state', ...MSG.reply, t: '+950 ms' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative; nothing is measured. Device B’s roll named its buy, but the buy was stamped after device A opened ticket 42, so naming it changes nothing.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
