import { C, Diagram, sequence } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'activity-and-push',
    width: 1500,
    height: 900,
    title: 'Activity and push · telling a player what others did',
    subtitle: 'The activity is committed with the toll. The push carries no amounts; the owner reads the rest from the View handler.',
    desc: 'Sequence: a visitor rolls onto another player\'s land, the command handler commits the toll and an activity, sends a push when allowed, and the owner reads the activity summary and the notification center from the view handler.',
  });
  const TS = ['node-alt', 'typescript'];
  const REPLY = { color: C.faint, dash: '5 4' };
  const spec = {
    x: 40,
    y: 100,
    width: 1420,
    actors: [
      { id: 'vis', icon: 'gen-mobile-client', label: 'Visitor', sub: 'another player' },
      { id: 'c', icon: 'lambda', label: 'Command handler', sub: 'Seoul', marks: TS },
      { id: 'db', icon: 'tech/postgresql', label: 'PostgreSQL', sub: 'Supabase, Seoul' },
      { id: 'push', icon: 'gen-alert', label: 'Push service', sub: 'Web Push' },
      { id: 'o', icon: 'gen-mobile-client', label: 'Owner', sub: 'the affected player' },
      { id: 'v', icon: 'lambda', label: 'View handler', sub: 'Seoul', marks: TS },
    ],
    rows: [
      { from: 'vis', to: 'c', label: "rolls onto the owner's land", tall: true },
      { from: 'c', to: 'db', step: 1, label: ['toll + activity for the owner,', 'same transaction'], color: C.data },
      { at: 'c', label: 'owner present? push allowed?' },
      { from: 'c', to: 'push', step: 2, label: 'send push' },
      { from: 'push', to: 'o', label: 'generic notification, no amounts', color: C.async },
      { from: 'o', to: 'v', step: 3, label: 'GetGameView' },
      { from: 'v', to: 'o', label: 'activity summary since last seen', ...REPLY },
      { from: 'o', to: 'v', step: 4, label: 'open notification center' },
      { from: 'v', to: 'o', label: 'activities, newest first', ...REPLY },
    ],
  };
  const bottom = sequence(d, spec);
  d.height = Math.round(bottom + 28);
  return d;
}
