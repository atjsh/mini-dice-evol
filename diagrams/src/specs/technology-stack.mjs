import { C, Diagram, textWidth } from '../lib.mjs';

const STATUS = {
  repo: { label: 'in the monorepo', color: C.ink },
  v1: { label: 'carried over from v1', color: C.data },
  planned: { label: 'planned', color: C.async, dash: '5 4' },
};

// Item kinds: m = mark with its name beneath, chip = text pill (no vector logo), note = short
// remark, gap = space between clusters. `over` puts a small caption above a run of marks.
const m = (icon, name) => ({ kind: 'm', icon, name });
const chip = (name) => ({ kind: 'chip', name });
const note = (name) => ({ kind: 'note', name });
const over = (caption, ...items) => ({ kind: 'over', caption, items });
const gap = { kind: 'gap' };

const TIERS = [
  ['Clients', [['repo', [
    over('Web', m('tech/react', 'React'), m('tech/typescript', 'TypeScript'), m('tech/vitejs', 'Vite')),
    gap,
    over('Apple', m('tech/swift', 'Swift · SwiftUI')),
    gap,
    over('Android', m('tech/kotlin', 'Kotlin'), m('tech/jetpackcompose', 'Jetpack Compose')),
  ]]]],
  ['Contract', [['repo', [chip('Connect RPC'), chip('Protobuf'), note('unary · binary')]]]],
  ['Compute', [['v1', [m('lambda', 'Event Function')]], ['repo', [m('res-edge', 'Lambda@Edge'), m('tech/node-alt', 'Node.js 24'), m('tech/typescript', 'TypeScript')]], ['planned', [m('sqs', 'SQS relay'), m('tech/rust', 'Rust')]]]],
  ['Data', [['v1', [m('tech/supabase', 'Supabase'), m('tech/postgresql', 'PostgreSQL')]]]],
  ['Sync', [['planned', [m('tech/webrtc', 'WebRTC')]]]],
  ['Build', [['repo', [m('tech/bazel', 'Bazel'), m('tech/pnpm', 'pnpm'), chip('esbuild')]]]],
];

const MARK = 44;
const BAND = 108; // height of a tier band
const PITCH = 128;
const X0 = 40;
const XC = 168; // where the marks start
const Y0 = 112;
const GAP = 34; // between status groups
const PILL = 10.5;
const pillW = (s) => textWidth(s, PILL, 700) + 18;

function itemWidth(it) {
  if (it.kind === 'm') return Math.max(74, textWidth(it.name, 12.5, 700) + 20);
  if (it.kind === 'chip') return textWidth(it.name, 14, 700) + 18 + 14;
  if (it.kind === 'over') return innerWidth(it.items);
  if (it.kind === 'gap') return 22;
  return textWidth(it.name, 13) + 16;
}
function innerWidth(items) {
  return items.reduce((a, it) => a + itemWidth(it), 0);
}
const groupWidth = ([status, items]) => Math.max(innerWidth(items), pillW(STATUS[status].label) + 8);

/** Marks of one status: the status pill sits on the band's top edge above them. */
function drawGroup(d, x, ry, [status, items]) {
  const st = STATUS[status];
  const gw = groupWidth([status, items]);
  d.pill(x, ry - 11, st.label, { fill: st.color, size: PILL });
  const flat = items.flatMap((it) => (it.kind === 'over' ? it.items : [it]));
  const hasMark = flat.some((it) => it.kind === 'm');
  const captioned = items.some((it) => it.kind === 'over');
  const top = ry + (captioned ? 37 : 26);
  const mid = hasMark ? top + MARK / 2 : ry + BAND / 2 + 4;
  const draw = (it, ix) => {
    const w = itemWidth(it);
    const cx = ix + w / 2;
    if (it.kind === 'over') {
      d.text(cx, ry + 28, it.caption, { size: 11.5, weight: 700, fill: C.muted, anchor: 'middle' });
      const tw = textWidth(it.caption, 11.5, 700) / 2 + 8;
      d.line(ix + 10, ry + 24, cx - tw, ry + 24);
      d.line(cx + tw, ry + 24, ix + w - 10, ry + 24);
      let jx = ix;
      for (const sub of it.items) jx += draw(sub, jx);
    } else if (it.kind === 'm') {
      if (st.dash) d.rect(cx - 37, top - 8, 74, MARK + 34, { stroke: st.color, sw: 1.3, dash: st.dash, rx: 10, fill: C.paper });
      d.icon(it.icon, cx - MARK / 2, top, MARK);
      d.text(cx, top + MARK + 17, it.name, { size: 12.5, weight: 700, anchor: 'middle' });
    } else if (it.kind === 'chip') {
      d.pill(cx, mid - 13, it.name, { fill: C.paper, color: C.ink, stroke: C.ink, size: 14, anchor: 'middle' });
    } else if (it.kind === 'note') {
      d.text(ix + 8, mid + 4.5, it.name, { size: 13, fill: C.muted });
    }
    return w;
  };
  let ix = x + (gw - innerWidth(items)) / 2;
  for (const it of items) ix += draw(it, ix);
  return gw;
}

export default function build() {
  const rowWidth = (groups) => groups.reduce((a, g) => a + groupWidth(g), 0) + GAP * (groups.length - 1);
  const width = Math.round(XC + Math.max(...TIERS.map(([, g]) => rowWidth(g))) + 24 + X0);
  const d = new Diagram({
    name: 'technology-stack',
    width,
    height: Y0 + (TIERS.length - 1) * PITCH + BAND + X0,
    title: 'Technology stack · what runs where',
    subtitle: 'Six tiers, clients to build.',
    desc: 'The technology of the rewrite by tier: clients, contract, compute, data, sync and build, each marked as in the monorepo, carried over from v1, or planned.',
  });

  // legend, right-aligned on the subtitle line
  let lx = width - X0;
  for (const key of ['planned', 'v1', 'repo']) {
    const w = pillW(STATUS[key].label);
    lx -= w;
    d.pill(lx, 54, STATUS[key].label, { fill: STATUS[key].color, size: PILL });
    lx -= 8;
  }
  d.text(lx - 4, 69.5, 'Status', { size: 12, weight: 700, fill: C.muted, anchor: 'end' });

  TIERS.forEach(([name, groups], i) => {
    const ry = Y0 + i * PITCH;
    d.rect(X0, ry, width - X0 * 2, BAND, { fill: C.wash, rx: 12 });
    d.text(X0 + 20, ry + BAND / 2 + 6, name, { size: 16, weight: 700 });
    let x = XC;
    for (const g of groups) x += drawGroup(d, x, ry, g) + GAP;
  });

  return d;
}
