import { C, Diagram, sequence } from '../lib.mjs';

// Section titles are drawn here, after the lifelines, with a halo in the band colour,
// so a long title never has a lifeline running through it.
function sectionTitles(d, { x, y, rows, rowH = 46, headH = 104 }) {
  let ry = y + headH + 10;
  for (const r of rows) {
    if (r.section) {
      d.text(x + 12, ry + 16.5, r.title, { size: 12, weight: 700, fill: C.ink, halo: r.tint || '#EEF2F6', cls: 'section' });
      ry += 34;
    } else ry += r.tall ? rowH + 16 : rowH;
  }
}

export default function build() {
  const d = new Diagram({
    name: 'stock-purchase',
    width: 1500,
    height: 900,
    title: 'Two devices, one balance · a stock purchase',
    subtitle: 'The primary commits the order once. The same offer sent from the second device is rejected, and both devices end on revision 42.',
    desc: 'Sequence of a stock purchase from a phone while a laptop of the same player sends the same offer: the first order commits revision 42, the second is rejected.',
  });
  const TS = ['node-alt', 'typescript'];
  const REPLY = { color: C.faint, dash: '5 4' };
  const spec = {
    x: 40,
    y: 100,
    width: 1420,
    actors: [
      { id: 'ph', icon: 'gen-mobile-client', label: 'Phone', sub: 'Player', marks: ['swift', 'kotlin'] },
      { id: 'l', icon: 'gen-client', label: 'Laptop', sub: 'same Player', marks: ['react'] },
      { id: 'i', icon: 'lambda', label: 'Intake', sub: 'Lambda@Edge', marks: TS },
      { id: 'c', icon: 'lambda', label: 'Command handler', sub: 'Seoul', marks: TS },
      { id: 'db', icon: 'tech/postgresql', label: 'PostgreSQL', sub: 'Supabase, Seoul' },
      { id: 'v', icon: 'lambda', label: 'View handler', sub: 'Seoul', marks: TS },
    ],
    rows: [
      { section: ' ', title: 'Both devices show revision 41, cash ₩100,000' },
      { from: 'ph', to: 'i', step: 1, label: 'TakeAction · buy 5 MTFC at ₩10,000' },
      { from: 'i', to: 'ph', step: 2, label: 'receipt · pending spend ₩50,000', ...REPLY },
      { from: 'i', to: 'c', label: 'order, via the relay queue', color: C.async, dash: '6 4', tall: true },
      { from: 'c', to: 'db', step: 3, label: ['lock player,', 'check offer and spendable cash,', 'commit revision 42'], color: C.data },
      { from: 'ph', to: 'v', step: 4, label: 'GetGameView' },
      { from: 'v', to: 'ph', label: 'snapshot, revision 42 · ₩50,000 + 5 shares', ...REPLY },
      { from: 'ph', to: 'l', label: 'snapshot over WebRTC', color: C.peer, dash: '5 4' },
      { section: ' ', title: 'The laptop sends the same offer', tint: '#FCEBE9' },
      { from: 'l', to: 'i', step: 5, label: 'TakeAction · same offer' },
      { from: 'i', to: 'c', label: 'order, via the relay queue', color: C.async, dash: '6 4' },
      { at: 'c', label: 'offer already used → conflict', color: C.bad },
      { from: 'l', to: 'v', label: 'GetOrderStatus' },
      { from: 'v', to: 'l', label: 'REJECTED · snapshot, revision 42', color: C.bad, dash: '5 4' },
    ],
  };
  const bottom = sequence(d, spec);
  sectionTitles(d, spec);
  d.height = Math.round(bottom + 28);
  return d;
}
