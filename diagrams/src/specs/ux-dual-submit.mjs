import { C, Diagram, LANES, MSG, feed, storyboard } from '../lib.mjs';

// S11 · Dual submit on the coin toss. An honest client stops at flip 2. A modified client
// sends the stop and flip 3 together, hoping to keep ₩40,000 if flip 3 loses. Rule 3: an
// opened flip beats the stop it did not name, in whatever order Seoul receives them.
export default function build() {
  const d = new Diagram({
    name: 'ux-dual-submit',
    width: 1500,
    height: 2300,
    title: 'S11 · Dual submit on the coin toss',
    subtitle: 'Sending the stop and the next flip together gains nothing: the opened flip counts, whatever reaches Seoul first.',
    desc: 'Two clients at flip 2 of the advanced coin toss with 40,000 won banked. The honest client stops and is paid. The modified client sends stop and flip 3 together; Intake opens flip 3, which loses; Seoul rejects the stop by rule 3 in both arrival orders, replaying if the stop arrived first, and pays nothing.',
  });
  const honest = { ...LANES.client, id: 'h', label: 'Honest client', sub: 'one action' };
  const modified = { ...LANES.client, id: 'm', label: 'Modified client', sub: 'stop + flip 3 at once' };
  const strip = ['Coin toss', '+2 Land', '+3 Infinite toss'];
  const bottom = storyboard(d, {
    y: 100,
    phoneH: 450,
    screens: [
      {
        step: 3,
        title: 'Honest: stop sent',
        time: '+60 ms',
        cash: '₩131,597',
        pending: '+₩40,000 pending',
        roll: 'waiting',
        strip,
        caption: ['Stop is a choice: SUBMITTED.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Stop']);
          feed.banner(d, a, y, 'Taking ₩40,000', { color: '#422006', border: '#F59E0B', sub: 'Seoul will confirm.' });
        },
      },
      {
        step: 6,
        title: 'Honest: paid',
        time: '+560 ms',
        cash: '₩171,597',
        strip,
        caption: ['Stop COMMITTED, +₩40,000.', 'New tickets: roll open.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Stop']);
          feed.banner(d, a, y, 'You took ₩40,000', { sub: 'Two wins on the advanced toss.' });
        },
      },
      {
        step: 10,
        title: 'Modified: both sent',
        time: '+65 ms',
        cash: '₩131,597',
        pending: '+₩40,000 pending',
        roll: 'waiting',
        strip,
        caption: ['Flip 3 opened: lost.', 'Stop SUBMITTED, as a fallback.'],
        draw(d, a) {
          let y = feed.mine(d, a, a.y, ['Stop', 'Flip: heads']);
          feed.card(d, a, y, ['Tails. You lost.'], { title: 'Flip 3' });
        },
      },
      {
        step: 16,
        title: 'Modified: ₩0',
        time: '+600 ms',
        cash: '₩131,597',
        strip,
        caption: ['Stop REJECTED by rule 3.', 'The same as sending flip 3 alone.'],
        draw(d, a) {
          let y = feed.card(d, a, a.y, ['Tails. You lost.'], { title: 'Flip 3' });
          feed.card(d, a, y, ['You had already flipped,', 'so the stop no longer counts.'], { title: 'Stop rejected' });
        },
      },
    ],
    seq: {
      actors: [honest, modified, LANES.intake, LANES.relay, LANES.command, LANES.view],
      rows: [
        { section: 'Both clients at flip 2: ₩40,000 banked' },
        { at: 'h', icon: 'gen-ssl-padlock', label: ['flip 3 sealed,', 'receipt f2'], ...MSG.sealed, t: '0 ms' },
        { section: 'Honest client: one action' },
        { from: 'h', to: 'intake', step: 1, label: 'TakeAction · stop + receipt f2', t: '0 ms' },
        { from: 'intake', to: 'relay', step: 2, label: 'SendMessage · stop', ...MSG.queued, t: '+35 ms' },
        { from: 'intake', to: 'h', step: 3, label: 'SUBMITTED · +₩40,000', ...MSG.reply, t: '+60 ms' },
        { from: 'relay', to: 'command', step: 4, label: 'Invoke · stop: pay ₩40,000', t: '+300 ms' },
        { from: 'h', to: 'view', step: 5, label: 'GetOrderStatus · stop', t: '+310 ms' },
        { from: 'view', to: 'h', step: 6, label: 'COMMITTED · cash, new chain', ...MSG.reply, t: '+560 ms' },
        { section: 'Modified client: stop and flip 3 together' },
        { from: 'm', to: 'intake', step: 7, label: 'stop + receipt f2', t: '0 ms' },
        { from: 'm', to: 'intake', step: 8, label: 'flip 3 + receipt f2', t: '+5 ms' },
        { from: 'intake', to: 'relay', step: 9, label: 'SendMessage · stop; flip 3', ...MSG.queued, t: '+40 ms' },
        { at: 'intake', icon: 'res-key', label: 'opens flip 3: lost', ...MSG.sealed, t: '+40 ms' },
        { from: 'intake', to: 'm', step: 10, label: 'flip 3 lost; stop SUBMITTED', ...MSG.reply, t: '+65 ms' },
        { section: 'Seoul, arrival order 1: flip 3 first' },
        { from: 'relay', to: 'command', step: 11, label: 'flip 3, then the stop', t: '+300 ms' },
        { at: 'command', side: 'left', label: ['flip 3 lost: the ladder ends at ₩0;', 'stop REJECTED: flip 3 was opened (rule 3)'], ...MSG.bad, t: '+300 ms' },
        { section: 'Seoul, arrival order 2: the stop first' },
        { from: 'relay', to: 'command', step: 12, label: 'the stop, then flip 3', t: '+300 ms' },
        { at: 'command', side: 'left', label: ['stop pays ₩40,000; then flip 3 arrives:', 'replay, stop REJECTED, ₩40,000 taken back'], ...MSG.bad, t: '+330 ms' },
        { section: 'The same end state either way' },
        { at: 'command', step: 13, side: 'left', label: ['ladder lost, ₩0;', 'activity with the reason'], t: '+340 ms' },
        { from: 'm', to: 'view', step: 14, label: 'GetOrderStatus · stop, flip 3', t: '+350 ms' },
        { from: 'view', to: 'm', step: 15, label: 'stop REJECTED: already flipped', ...MSG.reply, t: '+600 ms' },
        { at: 'm', step: 16, label: ['drops the +₩40,000,', 'shows why once'], ...MSG.render, t: '+600 ms' },
      ],
    },
  });
  d.text(40, bottom + 30, 'Times are illustrative; nothing is measured. Intake opens flip 3 without knowing about the stop; the rules in Seoul, not the edge, make the dual submit useless.', { size: 12, fill: C.muted });
  d.height = Math.round(bottom + 56);
  return d;
}
