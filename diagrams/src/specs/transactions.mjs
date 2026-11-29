import { C, Diagram, art } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'transactions',
    width: 1400,
    height: 720,
    title: 'Transactions · what each action locks',
    subtitle: 'One transaction per action. Numbers give the lock order: player rows first, by ID, then shared rows from left to right.',
    desc: 'Matrix of game actions against the rows they lock: player, land, land sale, pool, RPS game, coin-toss round and other players.',
  });

  const cols = [
    { id: 'player', label: 'Player', sub: 'cash · shares · position', icon: 'gen-user' },
    { id: 'others', label: 'Other players', sub: 'cash · holds', icon: 'gen-users' },
    { id: 'sale', label: 'Land sale', sub: 'entrants · cutoff', icon: 'gen-document' },
    { id: 'land', label: 'Land', sub: 'owner · expiry', art: 'land2' },
    { id: 'pool', label: 'Pool', sub: 'contributions', icon: 'gen-credentials' },
    { id: 'rps', label: 'RPS game', sub: 'last move', art: 'rps' },
    { id: 'coin', label: 'Coin-toss round', sub: 'score', art: 'minigameHard' },
  ];
  const rows = [
    { label: 'Roll onto an automatic stop', art: 'mapStarter', locks: ['player'] },
    { label: 'Roll onto a land', art: 'land3', locks: ['player', 'others', 'land'], nums: [1, 1, 2], note: 'the owner, if any' },
    { label: 'Enter a land draw', art: 'land3', locks: ['player', 'sale'] },
    { label: 'Settle a due land draw', art: 'land3', locks: ['others', 'sale', 'land'], nums: [1, 2, 3], note: 'first step of command and view handlers' },
    { label: 'Roll onto a pool', icon: 'gen-credentials', locks: ['player', 'pool'] },
    { label: 'RPS move', art: 'rps', locks: ['player', 'rps'] },
    { label: 'Coin-toss guess or stop', art: 'minigameHard', locks: ['player', 'coin'] },
    { label: 'Buy, buy more or sell shares', art: 'stock', locks: ['player'] },
  ];

  const x0 = 360;
  const colW = 142;
  const y0 = 108;
  const headH = 112;
  const rowH = 58;
  const cx = (i) => x0 + colW * i + colW / 2;
  const img = (name, x, y, s) =>
    d.add(`<image href="${art(name)}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 8px)"/>`);

  cols.forEach((c, i) => {
    if (c.art) img(c.art, cx(i) - 22, y0, 44);
    else d.icon(c.icon, cx(i) - 22, y0, 44);
    d.text(cx(i), y0 + 62, c.label, { size: 13, weight: 700, anchor: 'middle' });
    d.text(cx(i), y0 + 78, c.sub, { size: 11.5, fill: C.muted, anchor: 'middle' });
  });

  rows.forEach((r, j) => {
    const y = y0 + headH + j * rowH;
    if (j % 2 === 0) d.rect(40, y, 1320, rowH, { fill: C.wash });
    if (r.art) img(r.art, 54, y + 9, 40);
    else d.icon(r.icon, 54, y + 9, 40);
    d.text(108, y + (r.note ? 27 : 34), r.label, { size: 13, weight: 700 });
    if (r.note) d.text(108, y + 44, r.note, { size: 11.5, fill: C.muted });
    const idx = r.locks.map((id) => cols.findIndex((c) => c.id === id));
    const xs = idx.map(cx);
    d.line(Math.min(...xs), y + rowH / 2, Math.max(...xs), y + rowH / 2, { stroke: C.data, sw: 2 });
    r.locks.forEach((id, k) => d.step(r.nums ? r.nums[k] : k + 1, xs[k], y + rowH / 2, C.data));
  });
  d.line(40, y0 + headH, 1360, y0 + headH, { stroke: C.rule });

  const ly = y0 + headH + rows.length * rowH + 30;
  d.step(1, 54, ly - 4, C.data);
  d.text(74, ly, 'row lock, taken in this order, released at commit · the same number means one step, in ID order', { size: 12, fill: C.muted });
  return d;
}
