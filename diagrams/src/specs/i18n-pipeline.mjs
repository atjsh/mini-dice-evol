import { C, Diagram } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'i18n-pipeline',
    width: 1500,
    height: 520,
    title: 'Languages · one catalog, four targets',
    subtitle: 'ICU MessageFormat JSON is the only place a sentence is written. Bazel generates each platform’s native format.',
    desc: 'The en and ko ICU JSON catalogs are checked in CI and generated into an Apple String Catalog, Android strings.xml, a TypeScript module and server push texts.',
  });
  d.rect(40, 120, 300, 230, { fill: C.paper, stroke: C.ink, sw: 1.6, rx: 12, box: true });
  d.icon('gen-document', 56, 136, 36);
  d.text(104, 160, 'i18n/en.json, ko.json', { size: 15, weight: 700 });
  ['ICU MessageFormat', '{count, plural, one {# stop}', '  other {# stops}}', 'one flat key set'].forEach((l, i) =>
    d.text(56, 206 + i * 22, l, { size: 12.5, fill: C.muted, cls: 'label' }),
  );
  d.rect(400, 165, 210, 120, { fill: '#E6F4EA', stroke: C.good, sw: 1.6, rx: 12, box: true });
  d.text(416, 195, 'CI checks', { size: 15, weight: 700 });
  ['same keys everywhere', 'every message parses', 'same arguments'].forEach((l, i) => d.text(416, 220 + i * 18, l, { size: 12.5, fill: C.muted }));
  d.arrow([[340, 225], [396, 225]], { color: C.good });
  d.node(700, 190, { icon: 'tech/bazel', label: 'Bazel', sub: 'generate', size: 44 });
  d.arrow([[610, 225], [676, 212]], {});
  const targets = [
    ['Apple', '.xcstrings · per-app language', 'swift', 110],
    ['Android', 'strings.xml · locales_config', 'kotlin', 200],
    ['Web', 'typed TS module · intl-messageformat', 'typescript', 290],
    ['Server', 'push titles and bodies per device', 'node-alt', 380],
  ];
  for (const [name, sub, icon, y] of targets) {
    d.rect(860, y - 26, 420, 72, { fill: C.paper, stroke: C.rule, sw: 1.4, rx: 12, box: true });
    d.icon(`tech/${icon}`, 876, y - 10, 34);
    d.text(924, y + 4, name, { size: 15, weight: 700 });
    d.text(924, y + 24, sub, { size: 12.5, fill: C.muted });
    d.arrow([[724, 212], [800, 212], [800, y + 10], [856, y + 10]], { color: C.data });
  }
  d.text(40, 470, 'Each app follows its device’s language and switches live. No in-app language setting; the platform setting is the setting.', { size: 12.5, fill: C.muted });
  d.height = 500;
  return d;
}
