import { C, Diagram, sequence } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'land-order',
    width: 1500,
    height: 750,
    title: 'Land order · from tap to result',
    subtitle: 'Intake answers once the order is in its Region’s queue. Seoul enters it, and settles the draw on the first command or view after the cutoff.',
    desc: 'Sequence of a land order through Intake, the relay queue in the same Region, the command handler, PostgreSQL and the view handler.',
  });
  const TS = ['node-alt', 'typescript'];
  sequence(d, {
    x: 40,
    y: 100,
    width: 1420,
    actors: [
      { id: 'p', icon: 'gen-mobile-client', label: 'Player', sub: 'web or native', marks: ['react', 'swift', 'kotlin'] },
      { id: 'i', icon: 'lambda', label: 'Intake', sub: 'Lambda@Edge', marks: TS },
      { id: 'q', icon: 'sqs', label: 'Relay', sub: 'SQS + Event Function, same Region' },
      { id: 'c', icon: 'lambda', label: 'Command handler', sub: 'Seoul', marks: TS },
      { id: 'v', icon: 'lambda', label: 'View handler', sub: 'Seoul', marks: TS },
      { id: 'db', icon: 'tech/postgresql', label: 'PostgreSQL', sub: 'Supabase, Seoul' },
    ],
    rows: [
      { section: 'Submit' },
      { from: 'p', to: 'i', step: 1, label: 'TakeAction · buy offer, land name' },
      { from: 'i', to: 'q', step: 2, label: 'SendMessage · order', color: C.async },
      { from: 'i', to: 'p', step: 3, label: 'receipt · pending spend · checkAfterMs', color: C.faint, dash: '5 4' },
      { section: 'Enter', tint: '#FDF1E7' },
      { from: 'q', to: 'c', label: 'Invoke · sync, retried until accepted', color: C.async, dash: '6 4' },
      { from: 'c', to: 'db', step: 4, label: 'entry + hold, one transaction · first entry sets the cutoff', color: C.data },
      { section: 'Result', tint: '#E8F1FB' },
      { from: 'p', to: 'v', step: 5, label: 'GetOrderStatus, or the next GetGameView' },
      { from: 'v', to: 'db', step: 6, label: 'after the cutoff: lock, draw once, settle', color: C.data },
      { from: 'v', to: 'p', step: 7, label: 'WON or LOST · new snapshot', color: C.faint, dash: '5 4' },
    ],
  });
  return d;
}
