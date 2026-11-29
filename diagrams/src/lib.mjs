// Small SVG diagram kit for the Mini Dice proposals.
// One visual language for every diagram: AWS group borders, 48 px service icons with the
// label beneath, numbered steps on arrows, and no prose inside the picture.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

export const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Palette. Each colour has one meaning across the whole set. */
export const C = {
  ink: '#232F3E', // AWS squid ink: titles, labels, synchronous requests
  muted: '#5F6B7A', // secondary labels
  faint: '#8D99A8', // replies, rules
  rule: '#D5DBE1',
  paper: '#FFFFFF',
  wash: '#F6F8FA',
  async: '#C2570C', // queued / asynchronous delivery
  data: '#1B6AC9', // database traffic
  peer: '#0A7D5E', // device-to-device
  bad: '#C7261B', // rejection, expiry, failure
  good: '#1D8348',
  client: '#6D3FC0', // what the client draws, in storyboards
  sealed: '#9A6A00', // encrypted tickets
  // AWS group colours, taken from the group icons in the icon package.
  cloud: '#242F3E',
  region: '#00A4A6',
  vpc: '#8C4FFF',
  privateSubnet: '#00A4A6',
  publicSubnet: '#7AA116',
  // V1 web UI colours, used only inside player screens.
  uiBg: '#000000',
  uiCard: '#3F3F46',
  uiPanel: '#18181B',
  uiBlue: '#1A5CFF',
  uiText: '#FFFFFF',
  uiDim: '#A1A1AA',
  uiLock: '#64748B',
};

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v) => (Math.round(v * 100) / 100).toString();

/** Rough text width, good enough for chips and pills. Layout never depends on it for overlap safety. */
export function textWidth(s, size = 13, weight = 400) {
  let w = 0;
  for (const ch of String(s)) {
    if (/[ᄀ-ￜ]/.test(ch)) w += 1.0;
    else if (/[MW@₩]/.test(ch)) w += 0.86;
    else if (/[A-Z0-9]/.test(ch)) w += 0.64;
    else if (/[ilj.,:;'|!·]/.test(ch)) w += 0.27;
    else if (ch === ' ') w += 0.28;
    else w += 0.53;
  }
  return w * size * (weight >= 600 ? 1.05 : 1);
}

const iconCache = new Map();
let iconUse = 0;

function loadIcon(name) {
  if (iconCache.has(name)) return iconCache.get(name);
  const dir = name.startsWith('tech/') ? 'icons' : 'icons/aws';
  const file = join(HERE, dir, `${name}.svg`);
  let raw = readFileSync(file, 'utf8');
  raw = raw.replace(/<\?xml[^>]*\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<title>[\s\S]*?<\/title>/g, '').trim();
  const open = raw.match(/<svg\b[^>]*>/)[0];
  const vb = (open.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 48 48';
  const inner = raw.slice(raw.indexOf(open) + open.length, raw.lastIndexOf('</svg>')).replace(/\s+/g, ' ');
  // Simple Icons marks ship without a colour; give them their brand tone.
  const tint = { 'tech/node-alt': '#43853D', 'tech/webrtc': '#333333' }[name];
  const icon = { vb, inner: tint ? `<g fill="${tint}">${inner}</g>` : inner };
  iconCache.set(name, icon);
  return icon;
}

export class Diagram {
  constructor({ name, width, height, title, subtitle, desc }) {
    Object.assign(this, { name, width, height, title, subtitle, desc });
    this.body = [];
    this.markers = new Map();
    iconUse = 0; // icon id prefixes restart per diagram, so output does not depend on build order
    if (title) {
      this.text(40, 46, title, { size: 24, weight: 700 });
      if (subtitle) this.text(40, 70, subtitle, { size: 14, fill: C.muted });
    }
  }

  add(s) {
    this.body.push(s);
    return this;
  }

  /** Inline an icon. `x`,`y` are the top-left corner. */
  icon(name, x, y, size = 48) {
    const { vb, inner } = loadIcon(name);
    const p = `i${iconUse++}_`;
    const scoped = inner
      .replace(/\bid="([^"]+)"/g, (_, id) => `id="${p}${id}"`)
      .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${p}${id})`)
      .replace(/href="#([^"]+)"/g, (_, id) => `href="#${p}${id}"`);
    return this.add(
      `<svg x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}" viewBox="${vb}" data-icon="${name}">${scoped}</svg>`,
    );
  }

  text(x, y, s, { size = 13, weight = 400, fill = C.ink, anchor = 'start', italic = false, spacing, cls = 'label', halo = false } = {}) {
    const extra =
      (italic ? ' font-style="italic"' : '') +
      (spacing ? ` letter-spacing="${spacing}"` : '') +
      (halo ? ` paint-order="stroke" stroke="${halo === true ? C.paper : halo}" stroke-width="5" stroke-linejoin="round"` : '');
    return this.add(
      `<text x="${n(x)}" y="${n(y)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" class="${cls}"${extra}>${esc(s)}</text>`,
    );
  }

  /** Several lines, one <text> each, so the overlap check sees real boxes. */
  lines(x, y, arr, opts = {}) {
    const lh = opts.lineHeight || Math.round((opts.size || 13) * 1.35);
    arr.forEach((s, i) => this.text(x, y + i * lh, s, opts));
    return this;
  }

  rect(x, y, w, h, { fill = 'none', stroke = 'none', sw = 1, rx = 0, dash, box = false, opacity } = {}) {
    return this.add(
      `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity ? ` opacity="${opacity}"` : ''}${box ? ' data-box="1"' : ''}/>`,
    );
  }

  line(x1, y1, x2, y2, { stroke = C.rule, sw = 1, dash } = {}) {
    return this.add(
      `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`,
    );
  }

  /**
   * AWS-style group: a border in the group colour with the group icon in the top-left corner
   * and the label beside it.
   */
  group(x, y, w, h, { kind = 'generic', label, sub, icon } = {}) {
    const K = {
      cloud: { stroke: C.cloud, icon: 'group-aws-cloud', sw: 1.5 },
      region: { stroke: C.region, icon: 'group-region', dash: '6 4', sw: 1.5 },
      vpc: { stroke: C.vpc, icon: 'group-vpc', sw: 1.5 },
      az: { stroke: C.region, dash: '6 4', sw: 1.2 },
      private: { stroke: C.privateSubnet, icon: 'group-private-subnet', fill: '#E6F6F7', sw: 1 },
      public: { stroke: C.publicSubnet, icon: 'group-public-subnet', fill: '#F2F6E8', sw: 1 },
      generic: { stroke: C.faint, sw: 1.2 },
      plain: { stroke: C.rule, sw: 1, fill: C.wash },
    }[kind];
    this.rect(x, y, w, h, { stroke: K.stroke, sw: K.sw, dash: K.dash, fill: K.fill || 'none', box: true });
    const ic = icon || K.icon;
    let tx = x + 12;
    if (ic && ic.startsWith('tech/')) {
      this.icon(ic, x + 9, y + 6, 22);
      tx = x + 40;
    } else if (ic) {
      this.icon(ic, x, y, 32);
      tx = x + 42;
    }
    if (label) this.text(tx, y + 21, label, { size: 13, weight: 700, fill: K.stroke === C.faint || kind === 'plain' ? C.ink : K.stroke });
    if (sub) this.text(tx + textWidth(label, 13, 700) + 10, y + 21, sub, { size: 12, fill: C.muted });
    return { x, y, w, h };
  }

  /**
   * A node: icon with its name centred beneath, optional role line, optional software marks
   * tucked against the icon's lower-right corner. `cx` is the horizontal centre, `y` the icon top.
   */
  node(cx, y, { icon, label, sub, size = 48, marks = [], labelSize = 13 } = {}) {
    this.icon(icon, cx - size / 2, y, size);
    marks.forEach((m, i) => {
      const ms = 20;
      const mx = cx + size / 2 - 6 + i * (ms + 3);
      const my = y + size - ms + 6;
      this.rect(mx - 2, my - 2, ms + 4, ms + 4, { fill: C.paper, rx: 5, stroke: C.rule, sw: 0.8 });
      this.icon(`tech/${m}`, mx, my, ms);
    });
    let ty = y + size + 18;
    const labels = Array.isArray(label) ? label : label ? [label] : [];
    for (const l of labels) {
      this.text(cx, ty, l, { size: labelSize, weight: 700, anchor: 'middle' });
      ty += labelSize + 3;
    }
    const subs = Array.isArray(sub) ? sub : sub ? [sub] : [];
    for (const s of subs) {
      this.text(cx, ty, s, { size: 12, fill: C.muted, anchor: 'middle' });
      ty += 15;
    }
    return { cx, cy: y + size / 2, top: y, bottom: y + size, left: cx - size / 2, right: cx + size / 2, textBottom: ty - 12 };
  }

  marker(color) {
    if (!this.markers.has(color)) this.markers.set(color, `arr${this.markers.size}`);
    return this.markers.get(color);
  }

  /**
   * Arrow through `pts` ([[x,y],…]). `step` draws a numbered badge, `label` a short caption.
   * `at` (0–1) places the badge and caption along the longest segment unless `labelAt` is given.
   */
  arrow(pts, { color = C.ink, dash, label, step, at = 0.5, labelAt, labelDy = -8, anchor = 'middle', both = false, sw = 1.6 } = {}) {
    const id = this.marker(color);
    const d = pts.map((p) => `${n(p[0])},${n(p[1])}`).join(' ');
    this.add(
      `<polyline points="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''} marker-end="url(#${id})"${both ? ` marker-start="url(#${id}s)"` : ''} data-arrow="1"/>`,
    );
    if (both) this.markers.set(`${color}|start`, `${id}s`);
    // longest segment
    let best = 0;
    let bi = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (len > best) {
        best = len;
        bi = i;
      }
    }
    const [ax, ay] = pts[bi];
    const [bx, by] = pts[bi + 1];
    const px = labelAt ? labelAt[0] : ax + (bx - ax) * at;
    const py = labelAt ? labelAt[1] : ay + (by - ay) * at;
    const vertical = Math.abs(bx - ax) < Math.abs(by - ay);
    if (step != null) this.step(step, px, py, color);
    if (label) {
      const labels = Array.isArray(label) ? label : [label];
      if (vertical && !labelAt) {
        labels.forEach((l, i) => this.text(px + (step != null ? 18 : 8), py + 4 + i * 15, l, { size: 12, fill: color, weight: 600, cls: 'arrow-label' }));
      } else {
        const sx = step != null && anchor === 'start' ? px + 18 : px;
        const sy = step != null && anchor === 'middle' ? py - 10 : py;
        labels.forEach((l, i) => this.text(sx, sy + labelDy + (i - labels.length + 1) * 15, l, { size: 12, fill: color, weight: 600, anchor, cls: 'arrow-label' }));
      }
    }
    return this;
  }

  step(num, x, y, color = C.ink) {
    this.add(`<circle cx="${n(x)}" cy="${n(y)}" r="11" fill="${color}" stroke="${C.paper}" stroke-width="2" data-step="${num}"/>`);
    return this.text(x, y + 4.2, String(num), { size: 12, weight: 700, fill: C.paper, anchor: 'middle', cls: 'step' });
  }

  /** Small rounded tag, e.g. a state name. Returns its width. */
  pill(x, y, s, { fill = C.ink, color = C.paper, size = 12, weight = 700, anchor = 'start', stroke } = {}) {
    const w = textWidth(s, size, weight) + 18;
    const left = anchor === 'middle' ? x - w / 2 : x;
    this.rect(left, y, w, size + 12, { fill, rx: (size + 12) / 2, stroke: stroke || 'none' });
    this.text(left + w / 2, y + size + 3.5, s, { size, weight, fill: color, anchor: 'middle', cls: 'pill' });
    return w;
  }

  toString() {
    const defs = [...this.markers.entries()]
      .map(([color, id]) => {
        if (color.endsWith('|start')) {
          const c = color.split('|')[0];
          return `<marker id="${id}" viewBox="0 0 10 10" refX="1.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto"><path d="M10,0.8 L1,5 L10,9.2 z" fill="${c}"/></marker>`;
        }
        return `<marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto"><path d="M0,0.8 L9,5 L0,9.2 z" fill="${color}"/></marker>`;
      })
      .join('');
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}" role="img">` +
      `<title>${esc(this.title || this.name)}</title>` +
      (this.desc ? `<desc>${esc(this.desc)}</desc>` : '') +
      `<defs>${defs}</defs>` +
      `<rect width="${this.width}" height="${this.height}" fill="${C.paper}"/>\n` +
      this.body.join('\n') +
      '\n</svg>\n'
    );
  }
}

/** V1 stop artwork as a data URI, so the SVG stays self-contained. */
export function art(name) {
  return 'data:image/png;base64,' + readFileSync(join(HERE, 'icons', 'art', `${name}.png`)).toString('base64');
}

/** World land outline from Natural Earth 1:110m, equirectangular, cropped to inhabited latitudes. */
export function worldMap(d, x, y, w, h, { fill = '#E3E9EE', stroke = '#C9D3DB' } = {}) {
  const geo = JSON.parse(readFileSync(join(HERE, 'data', 'natural-earth-110m-land.geojson'), 'utf8'));
  const latTop = 80;
  const latBot = -56;
  const px = (lon) => x + ((lon + 180) / 360) * w;
  const py = (lat) => y + ((latTop - lat) / (latTop - latBot)) * h;
  const rings = [];
  const feats = geo.features || [geo];
  for (const f of feats) {
    const g = f.geometry || f;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys) {
      const ring = poly[0];
      if (ring.every(([, lat]) => lat < latBot)) continue;
      rings.push(
        'M' +
          ring
            .map(([lon, lat]) => `${n(px(lon))},${n(py(Math.max(latBot, Math.min(latTop, lat))))}`)
            .join('L') +
          'Z',
      );
    }
  }
  d.add(`<path d="${rings.join('')}" fill="${fill}" stroke="${stroke}" stroke-width="0.6"/>`);
  return { px, py };
}

/**
 * A phone frame showing the game screen in the v1 look: dark feed, grey result cards on the
 * left, the player's own action on the right, the stop strip and the roll button.
 * `draw(d, area)` paints the feed inside `area`.
 */
export function phone(d, x, y, w, h, { cash, pending, roll = 'roll', rollText, strip = [], draw, badge } = {}) {
  d.rect(x, y, w, h, { fill: '#0B0B0D', rx: 34, stroke: '#2A2A2E', sw: 2 });
  d.rect(x + 8, y + 8, w - 16, h - 16, { fill: C.uiBg, rx: 27 });
  d.add(`<rect x="${n(x + 18)}" y="${n(y + 8)}" width="${n(w - 36)}" height="${n(h - 16)}" fill="none" data-phone="1"/>`);
  d.rect(x + w / 2 - 38, y + 16, 76, 20, { fill: '#0B0B0D', rx: 10 });
  const ix = x + 20;
  const iw = w - 40;
  // header: wordmark and cash
  d.text(ix, y + 62, 'Mini', { size: 17, weight: 700, fill: C.uiText, cls: 'ui' });
  d.text(ix + 38, y + 62, 'Dice', { size: 17, weight: 700, fill: '#EF5350', cls: 'ui' });
  d.text(ix + iw, y + 55, cash, { size: 15, weight: 700, fill: C.uiText, anchor: 'end', cls: 'ui' });
  if (pending) d.text(ix + iw, y + 71, pending, { size: 11, weight: 600, fill: '#FBBF24', anchor: 'end', cls: 'ui' });
  if (badge) {
    const bw = textWidth(badge, 10, 700) + 14;
    d.rect(ix, y + 66, bw, 15, { fill: '#7F1D1D', rx: 7.5 });
    d.text(ix + bw / 2, y + 77, badge, { size: 10, weight: 700, fill: '#FECACA', anchor: 'middle', cls: 'ui' });
  }
  d.line(ix, y + 82, ix + iw, y + 82, { stroke: '#27272A' });
  // footer: stop strip and roll button
  const by = y + h - 70;
  const sy = by - 40;
  d.rect(ix, sy, iw, 30, { fill: C.uiPanel, rx: 9, stroke: '#27272A' });
  let sx = ix + 10;
  strip.forEach((s, i) => {
    d.text(sx, sy + 19.5, s, { size: 11, weight: i === 0 ? 700 : 500, fill: i === 0 ? C.uiText : C.uiDim, cls: 'ui' });
    sx += textWidth(s, 11, i === 0 ? 700 : 500) + 14;
    if (i < strip.length - 1) d.line(sx - 7, sy + 8, sx - 7, sy + 22, { stroke: '#3F3F46' });
  });
  const locked = roll === 'locked' || roll === 'waiting';
  d.rect(ix, by, iw, 42, { fill: locked ? C.uiLock : C.uiBlue, rx: 12 });
  const label = rollText || (roll === 'locked' ? 'Finish this stop first' : roll === 'waiting' ? 'Waiting for Seoul…' : 'Roll the dice');
  d.text(ix + iw / 2, by + 26.5, label, { size: 14, weight: 700, fill: C.uiText, anchor: 'middle', cls: 'ui' });
  if (draw) draw(d, { x: ix, y: y + 94, w: iw, h: sy - (y + 94) - 8 });
}

/** Feed pieces for `phone`. Each returns the y just below what it drew. */
export const feed = {
  card(d, a, y, lines, { title, w, art } = {}) {
    const cw = w || a.w - 34;
    const lh = 15;
    const hh = 14 + (title ? 18 : 0) + lines.length * lh + 8;
    const ch = Math.max(hh, art ? 64 : 0);
    d.rect(a.x, y, cw, ch, { fill: C.uiCard, rx: 12 });
    let ty = y + 21;
    if (title) {
      d.text(a.x + 12, ty, title, { size: 13, weight: 700, fill: C.uiText, cls: 'ui' });
      ty += 18;
    }
    lines.forEach((l, i) => d.text(a.x + 12, ty + i * lh, l, { size: 11.5, fill: '#E4E4E7', cls: 'ui' }));
    if (art) d.add(`<image href="${art}" x="${n(a.x + cw - 56)}" y="${n(y + 8)}" width="48" height="48" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 8px)"/>`);
    return y + ch + 8;
  },
  mine(d, a, y, lines) {
    const w = Math.max(...lines.map((l) => textWidth(l, 11, 700))) + 24;
    const h = 12 + lines.length * 15 + 4;
    d.rect(a.x + a.w - w, y, w, h, { fill: '#1E293B', rx: 10 });
    lines.forEach((l, i) => d.text(a.x + a.w - 12, y + 19 + i * 15, l, { size: 11, weight: 700, fill: '#CBD5E1', anchor: 'end', cls: 'ui' }));
    return y + h + 8;
  },
  form(d, a, y, { title, rows, field, button, done }) {
    const cw = a.w - 60;
    const h = done ? 58 : 44 + Math.ceil(rows.length / 2) * 34 + (field ? 50 : 0) + 44;
    d.rect(a.x, y, cw, h, { fill: C.uiPanel, rx: 14, stroke: '#52525B', sw: 1.2 });
    d.text(a.x + 14, y + 26, title, { size: 14, weight: 700, fill: C.uiText, cls: 'ui' });
    if (done) {
      d.text(a.x + 14, y + 44, done, { size: 11.5, fill: '#E4E4E7', cls: 'ui' });
      return y + h + 8;
    }
    let ry = y + 46;
    rows.forEach(([k, v], i) => {
      const cx = a.x + 14 + (i % 2) * (cw / 2 - 6);
      const cy = ry + Math.floor(i / 2) * 34;
      d.text(cx, cy, k, { size: 9.5, weight: 600, fill: C.uiDim, cls: 'ui' });
      d.text(cx, cy + 15, v, { size: 13, weight: 600, fill: C.uiText, cls: 'ui' });
    });
    ry += Math.ceil(rows.length / 2) * 34;
    if (field) {
      d.text(a.x + 14, ry, field[0], { size: 9.5, weight: 600, fill: C.uiDim, cls: 'ui' });
      d.rect(a.x + 14, ry + 6, cw - 28, 26, { fill: '#E5E7EB', rx: 3 });
      d.text(a.x + 22, ry + 23.5, field[1], { size: 12, fill: '#18181B', cls: 'ui' });
      ry += 50;
    }
    const bw = textWidth(button, 12, 700) + 34;
    d.rect(a.x + cw / 2 - bw / 2, ry, bw, 30, { fill: C.uiBlue, rx: 9 });
    d.text(a.x + cw / 2, ry + 19.5, button, { size: 12, weight: 700, fill: C.uiText, anchor: 'middle', cls: 'ui' });
    return y + h + 8;
  },
  /** The player's roll: two die faces and a caption, right-aligned like the player's own bubble. */
  dice(d, a, y, [d1, d2], caption) {
    const s = 24;
    const cw = textWidth(caption, 11, 700);
    const w = s * 2 + 6 + 12 + cw + 24;
    const h = s + 16;
    const x0 = a.x + a.w - w;
    d.rect(x0, y, w, h, { fill: '#1E293B', rx: 10 });
    const pips = {
      1: [[0.5, 0.5]],
      2: [[0.25, 0.25], [0.75, 0.75]],
      3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
      4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
      5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
      6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]],
    };
    [d1, d2].forEach((v, i) => {
      const dx = x0 + 12 + i * (s + 6);
      d.rect(dx, y + 8, s, s, { fill: '#F4F4F5', rx: 5 });
      for (const [px, py] of pips[v]) d.add(`<circle cx="${n(dx + px * s)}" cy="${n(y + 8 + py * s)}" r="2.4" fill="#18181B"/>`);
    });
    d.text(x0 + w - 12, y + h / 2 + 4, caption, { size: 11, weight: 700, fill: '#CBD5E1', anchor: 'end', cls: 'ui' });
    return y + h + 8;
  },
  /** A card whose content is still on its way from Seoul. */
  waiting(d, a, y, title, line = 'Waiting for Seoul…') {
    const cw = a.w - 34;
    d.rect(a.x, y, cw, 52, { fill: '#27272A', rx: 12, stroke: '#71717A', sw: 1.2, dash: '5 4' });
    d.text(a.x + 12, y + 21, title, { size: 13, weight: 700, fill: C.uiText, cls: 'ui' });
    d.text(a.x + 12, y + 39, line, { size: 11.5, weight: 600, fill: '#FBBF24', cls: 'ui' });
    return y + 60;
  },
  /** A result whose amount changed when Seoul committed it. */
  corrected(d, a, y, title, before, after, note) {
    const cw = a.w - 34;
    const h = note ? 70 : 54;
    d.rect(a.x, y, cw, h, { fill: C.uiCard, rx: 12, stroke: '#FBBF24', sw: 1.2 });
    d.text(a.x + 12, y + 21, title, { size: 13, weight: 700, fill: C.uiText, cls: 'ui' });
    d.text(a.x + 12, y + 40, before, { size: 11.5, fill: C.uiDim, cls: 'ui' });
    const bw = textWidth(before, 11.5);
    d.line(a.x + 11, y + 36, a.x + 13 + bw, y + 36, { stroke: C.uiDim, sw: 1.2 });
    d.text(a.x + 22 + bw, y + 40, after, { size: 11.5, weight: 700, fill: '#FDE68A', cls: 'ui' });
    if (note) d.text(a.x + 12, y + 58, note, { size: 10.5, fill: '#E4E4E7', cls: 'ui' });
    return y + h + 8;
  },
  banner(d, a, y, text, { color = '#14532D', border = '#22C55E', sub } = {}) {
    const h = sub ? 52 : 36;
    d.rect(a.x, y, a.w, h, { fill: color, rx: 12, stroke: border, sw: 1.2 });
    d.text(a.x + 14, y + 23, text, { size: 13, weight: 700, fill: C.uiText, cls: 'ui' });
    if (sub) d.text(a.x + 14, y + 40, sub, { size: 11, fill: '#E4E4E7', cls: 'ui' });
    return y + h + 8;
  },
};

/**
 * Sequence diagram. `actors` get an icon header and a lifeline; `rows` are messages
 * ({ from, to, label, step, color, dash }), self-notes ({ at, label, step }) or
 * section bands ({ section }). Returns the y below the last row.
 */
export function sequence(d, { x, y, width, actors, rows, rowH = 46, headH = 104, timeGutter = 0 }) {
  // An optional left gutter carries an illustrative time for each row ({ t: '+60 ms' }).
  if (timeGutter) {
    d.text(x + 4, y + headH - 8, 'time', { size: 11, weight: 700, fill: C.muted, cls: 'label' });
    x += timeGutter;
    width -= timeGutter;
  }
  const gap = width / actors.length;
  const cx = Object.fromEntries(actors.map((a, i) => [a.id, x + gap * i + gap / 2]));
  for (const a of actors) d.node(cx[a.id], y, { icon: a.icon, label: a.label, sub: a.sub, marks: a.marks || [] });
  const top = y + headH;
  let ry = top + 10;
  const marks = [];
  for (const r of rows) {
    if (r.section) {
      marks.push({ band: ry, title: r.section, tint: r.tint });
      ry += 34;
    } else {
      marks.push({ row: ry + rowH / 2, r });
      ry += r.tall ? rowH + 16 : rowH;
    }
  }
  const bottom = ry + 6;
  const bandX = x - timeGutter;
  const bandW = width + timeGutter;
  for (const m of marks) {
    if (m.band != null) {
      d.rect(bandX, m.band, bandW, 24, { fill: m.tint || '#EEF2F6' });
    }
  }
  for (const a of actors) d.line(cx[a.id], top, cx[a.id], bottom, { stroke: C.faint, dash: '3 5' });
  // Titles after the lifelines, haloed in the band colour, so no lifeline runs through them.
  for (const m of marks) {
    if (m.band != null && m.title.trim()) d.text(bandX + 12, m.band + 16.5, m.title, { size: 12, weight: 700, fill: C.ink, cls: 'section', halo: m.tint || '#EEF2F6' });
  }
  for (const m of marks) {
    if (m.row == null) continue;
    const { r } = m;
    const yy = m.row + 6;
    const color = r.color || C.ink;
    if (r.t && timeGutter) d.text(bandX + 4, yy + 4, r.t, { size: 11.5, weight: 600, fill: C.muted, cls: 'label' });
    if (r.at) {
      // something an actor does on its own
      const ax = cx[r.at];
      d.rect(ax - 5, yy - 12, 10, 24, { fill: color, rx: 2 });
      if (r.step != null) d.step(r.step, ax - 22, yy, color);
      const left = r.side === 'left';
      let lx = left ? ax - (r.step != null ? 40 : 14) : ax + 14;
      if (r.icon) {
        d.icon(r.icon, left ? lx - 20 : lx, yy - 10, 20);
        lx += left ? -26 : 26;
      }
      (Array.isArray(r.label) ? r.label : [r.label]).forEach((l, i, arr) =>
        d.text(lx, yy + 4 + (i - (arr.length - 1) / 2) * 15, l, { size: 12, weight: 600, fill: color, anchor: left ? 'end' : 'start', halo: true, cls: 'arrow-label' }),
      );
      continue;
    }
    const x1 = cx[r.from];
    const x2 = cx[r.to];
    const dir = x2 > x1 ? 1 : -1;
    d.arrow([[x1 + dir * 2, yy], [x2 - dir * 3, yy]], { color, dash: r.dash });
    if (r.step != null) d.step(r.step, x1 + dir * 20, yy, color);
    const near = r.step != null ? x1 + dir * 38 : x1 + dir * 12;
    const labels = Array.isArray(r.label) ? r.label : [r.label];
    labels.forEach((l, i) =>
      d.text(near, yy - 9 - (labels.length - 1 - i) * 15, l, { size: 12, weight: 600, fill: color, anchor: dir > 0 ? 'start' : 'end', halo: true, cls: 'arrow-label' }),
    );
  }
  return bottom;
}

/** Lifelines shared by every storyboard, so each scenario reads the same way. */
export const LANES = {
  client: { id: 'client', icon: 'gen-mobile-client', label: 'Player', sub: 'web or native', marks: ['react', 'swift', 'kotlin'] },
  intake: { id: 'intake', icon: 'lambda', label: 'Intake', sub: 'Lambda@Edge, near the player', marks: ['node-alt', 'typescript'] },
  relay: { id: 'relay', icon: 'sqs', label: 'Relay', sub: 'SQS + Event Function, same Region' },
  command: { id: 'command', icon: 'lambda', label: 'Command handler', sub: 'Seoul', marks: ['node-alt', 'typescript'] },
  view: { id: 'view', icon: 'lambda', label: 'View handler', sub: 'Seoul', marks: ['node-alt', 'typescript'] },
  db: { id: 'db', icon: 'tech/postgresql', label: 'PostgreSQL', sub: 'Supabase, Seoul' },
};

/** Message styles used by storyboards. */
export const MSG = {
  reply: { color: C.faint, dash: '5 4' },
  queued: { color: C.async, dash: '6 4' },
  data: { color: C.data },
  render: { color: C.client },
  sealed: { color: C.sealed },
  bad: { color: C.bad },
};

/**
 * A storyboard: a row of phone screens, each tagged with the step that produced it, above a
 * timed sequence of the calls behind them. `screens` are `phone()` options plus
 * `{ step, title, caption: [lines], time }`.
 */
export function storyboard(d, { y, screens, phoneW = 270, phoneH = 440, seq }) {
  const left = 40;
  const span = d.width - 80;
  const gap = (span - screens.length * phoneW) / Math.max(1, screens.length - 1);
  screens.forEach((s, i) => {
    const px = left + i * (phoneW + gap);
    if (s.step != null) d.step(s.step, px + 11, y + 11, C.client);
    d.text(px + (s.step != null ? 30 : 0), y + 16, s.title, { size: 14, weight: 700 });
    if (s.time) d.text(px + phoneW, y + 16, s.time, { size: 12, weight: 600, fill: C.muted, anchor: 'end' });
    phone(d, px, y + 32, phoneW, phoneH, s);
    (s.caption || []).forEach((l, j) => d.text(px, y + 32 + phoneH + 22 + j * 16, l, { size: 12, fill: C.muted }));
    if (i < screens.length - 1 && gap > 40) d.arrow([[px + phoneW + 12, y + 32 + phoneH / 2], [px + phoneW + gap - 12, y + 32 + phoneH / 2]], { color: C.faint });
  });
  const capLines = Math.max(0, ...screens.map((s) => (s.caption || []).length));
  const sy = y + 32 + phoneH + 22 + capLines * 16 + 24;
  const spec = { x: 40, y: sy, width: d.width - 80, timeGutter: 70, ...seq };
  return sequence(d, spec);
}
