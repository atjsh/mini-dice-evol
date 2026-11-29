import { C, Diagram } from '../lib.mjs';

function card(d, x, y, w, h, title, lines, { stroke = C.ink, fill = C.paper, icon } = {}) {
  d.rect(x, y, w, h, { fill, stroke, sw: 1.6, rx: 12, box: true });
  let tx = x + 16;
  if (icon) {
    d.icon(icon, x + 14, y + 14, 32);
    tx = x + 56;
  }
  d.text(tx, y + 36, title, { size: 15, weight: 700 });
  lines.forEach((l, i) => d.text(x + 16, y + 70 + i * 19, l, { size: 12.5, fill: C.muted }));
}

export default function build() {
  const d = new Diagram({
    name: 'currency-flow',
    width: 1500,
    height: 470,
    title: 'Money · stored in units, shown in your currency',
    subtitle: '1 unit = $0.001. Seoul decides in units only; the client converts for display with the admin-published rate table.',
    desc: 'An admin publishes a versioned rate table; Seoul stores units and sends the table version in the game view; the client converts units to USD to the display currency and formats it.',
  });
  card(d, 40, 120, 300, 200, 'Admin app', ['edit rates per US dollar', 'preview a 10,000-unit toll', 'publish as a new version', 'history kept'], { icon: 'gen-user' });
  card(d, 420, 120, 320, 200, 'Seoul', ['amounts: integers of units', 'rate tables, versioned', 'game view carries the', 'current table version'], { icon: 'tech/postgresql', stroke: C.data, fill: '#E8F1FB' });
  card(d, 820, 120, 320, 200, 'Client', ['units × 0.001 = USD', 'USD × rate = display currency', 'round to the minor unit', 'format in the UI locale'], { icon: 'gen-mobile-client' });
  d.arrow([[340, 220], [416, 220]], { label: 'publish' });
  d.arrow([[740, 220], [816, 220]], { label: 'game view' });
  const ex = [
    ['10,000 units', 'en-US · USD', '$10.00'],
    ['10,000 units', 'ko-KR · KRW', '₩13,800'],
    ['10,000 units', 'de-DE · EUR', '9,30 €'],
  ];
  d.rect(1180, 120, 290, 200, { fill: C.wash, stroke: C.rule, rx: 12, box: true });
  d.text(1196, 150, 'One toll, three players', { size: 14, weight: 700 });
  ex.forEach(([u, l, s], i) => {
    d.text(1196, 186 + i * 40, l, { size: 12, fill: C.muted });
    d.text(1196, 204 + i * 40, `${u} → ${s}`, { size: 13.5, weight: 700 });
  });
  d.arrow([[1140, 220], [1176, 220]], {});
  d.text(40, 380, 'Rates are illustrative demo values (₩1,380 and €0.93 per dollar). A new table changes what is shown, never what is stored.', { size: 12.5, fill: C.muted });
  d.height = 410;
  return d;
}
