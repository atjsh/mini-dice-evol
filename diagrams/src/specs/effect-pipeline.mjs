import { C, Diagram } from '../lib.mjs';

/** A rounded box with a title and lines, for files and runtimes. */
function box(d, x, y, w, h, title, lines, { stroke = C.ink, fill = C.paper } = {}) {
  d.rect(x, y, w, h, { fill, stroke, sw: 1.6, rx: 12, box: true });
  d.text(x + 16, y + 28, title, { size: 15, weight: 700 });
  lines.forEach((l, i) => d.text(x + 16, y + 52 + i * 18, l, { size: 12.5, fill: C.muted }));
}

export default function build() {
  const d = new Diagram({
    name: 'effect-pipeline',
    width: 1500,
    height: 560,
    title: 'Dice effects · one data file, one planner, three runtimes',
    subtitle: 'An effect is data. Each platform plans the throw with the same rigid-body planner and the same random numbers, then samples it and checks golden frames.',
    desc: 'Effect data and glTF assets feed a rigid-body planner and a pure sampler implemented on web, Apple and Android; conformance tests and golden frames check that all three agree.',
  });
  box(d, 40, 120, 300, 150, 'dice_effect.proto', ['how the dice move: toss, release,', 'hover, cup, spoon', 'prop keyframes · cues · bursts']);
  box(d, 40, 300, 300, 110, 'Assets', ['one die (glTF, atlas, matcap)', 'small props per effect']);
  d.arrow([[340, 195], [470, 195]], { label: 'buf generate', at: 0.5 });
  d.arrow([[340, 355], [400, 355], [400, 215], [470, 215]], {});

  box(d, 470, 120, 330, 200, 'Planner + sampler', ['flights, contacts, settling', 'plan = f(effect, seed, rest, reply)', 'die = q(t) · S, S one of 24 turns,', 'switched out of sight or in a blur', 'Mulberry32 · pure per frame'], { stroke: C.data, fill: '#E8F1FB' });

  const rt = [
    ['Web', 'react-three-fiber · three.js', 'react', 140],
    ['Apple', 'RealityKit · USDZ from glTF', 'swift', 260],
    ['Android', 'Filament · glTF', 'kotlin', 380],
  ];
  for (const [name, sub, icon, y] of rt) {
    d.rect(930, y - 30, 300, 92, { fill: C.paper, stroke: C.rule, sw: 1.4, rx: 12, box: true });
    d.icon(`tech/${icon}`, 946, y - 12, 36);
    d.text(994, y + 6, name, { size: 15, weight: 700 });
    d.text(994, y + 26, sub, { size: 12.5, fill: C.muted });
    d.arrow([[800, 220], [860, 220], [860, y + 16], [926, y + 16]], { color: C.data });
  }
  box(d, 1270, 150, 200, 260, 'Checks', ['all 36 face pairs', 'every reply time', 'no sinking, no overlap', 'gravity-only flight', 'golden frames from', '#/frames, per platform'], { stroke: C.good, fill: '#E6F4EA' });
  d.arrow([[1230, 290], [1266, 290]], { color: C.good });
  d.text(40, 470, 'The demo implements the web runtime and the checks: demo/src/dice/ and demo/tests/dice.test.ts.', { size: 12.5, fill: C.muted });
  d.height = 500;
  return d;
}
