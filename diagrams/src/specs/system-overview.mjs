import { C, Diagram, worldMap } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'system-overview',
    width: 1650,
    height: 965,
    title: 'Mini Dice rewrite · system overview',
    subtitle: 'One global entry, Intake on Lambda@Edge, a queue and relay in each edge Region, Event Functions beside the database in Seoul.',
    desc: 'Players reach CloudFront. TakeAction is answered by Intake on Lambda@Edge, which queues the order in its own Region; a relay forwards it to the command handler in Seoul. Game views, order status and signaling go to Seoul, which owns PostgreSQL on Supabase.',
  });
  const TS = ['node-alt', 'typescript'];

  // ── Players ────────────────────────────────────────────────────────────────
  d.group(40, 100, 250, 830, { kind: 'plain', label: 'Players' });
  const map = worldMap(d, 52, 138, 226, 121);
  for (const [lon, lat] of [[127, 37.5], [2.3, 48.9], [-79.4, 43.7], [-46.6, -23.5], [151.2, -33.9], [36.8, -1.3], [-122.3, 37.8], [77.2, 28.6]]) {
    d.add(`<circle cx="${map.px(lon).toFixed(1)}" cy="${map.py(lat).toFixed(1)}" r="3.4" fill="${C.peer}" stroke="#fff" stroke-width="1.2"/>`);
  }
  d.node(100, 330, { icon: 'gen-client', label: 'Web', sub: 'React', marks: ['react', 'typescript'] });
  const phone = d.node(208, 330, { icon: 'gen-mobile-client', label: 'iOS · Android', sub: 'SwiftUI · Compose', marks: ['swift', 'kotlin'] });
  const second = d.node(160, 520, { icon: 'gen-mobile-client', label: 'Second device', sub: 'same player', marks: ['webrtc'] });
  d.arrow([[208, 428], [208, 472], [160, 472], [160, 514]], { color: C.peer, both: true, dash: '5 4', label: 'WebRTC', labelAt: [219, 462], anchor: 'start', labelDy: 0 });

  // legend
  const lx = 58;
  let ly = 770;
  d.text(lx, ly, 'Arrows', { size: 12, weight: 700 });
  for (const [color, dash, label] of [
    [C.ink, null, 'request'],
    [C.async, '6 4', 'queued delivery'],
    [C.data, null, 'database'],
    [C.peer, '5 4', 'device to device'],
  ]) {
    ly += 24;
    d.arrow([[lx, ly - 4], [lx + 50, ly - 4]], { color, dash });
    d.text(lx + 62, ly, label, { size: 12, fill: C.muted });
  }

  // ── AWS Cloud ──────────────────────────────────────────────────────────────
  d.group(340, 100, 1040, 830, { kind: 'cloud', label: 'AWS Cloud' });
  const r53 = d.node(430, 165, { icon: 'route53', label: 'Route 53', sub: 'DNS alias' });
  const cf = d.node(430, 330, { icon: 'cloudfront', label: 'CloudFront', sub: ['one distribution', 'no caching'] });
  d.arrow([[430, 262], [430, 324]], { color: C.faint, dash: '4 4' });

  // Edge (drawn as a stack: CloudFront replicates the one function to many locations)
  for (const o of [16, 8]) d.rect(650 + o, 140 + o, 420, 285, { stroke: C.faint, sw: 1, fill: C.paper, opacity: 0.55 });
  d.rect(650, 140, 420, 285, { fill: C.paper });
  d.group(650, 140, 420, 285, { kind: 'generic', label: 'Edge', sub: 'Lambda@Edge · near the player' });
  d.node(720, 240, { icon: 'res-edge', label: 'Edge location', sub: 'TakeAction' });
  d.node(880, 190, { icon: 'lambda', label: 'Intake', sub: ['verify · queue', 'open a ticket'], marks: TS });
  d.node(880, 318, { icon: 'res-key', label: 'Keys', sub: 'ticket · receipt', size: 40, labelSize: 12 });
  d.arrow([[744, 256], [800, 256], [800, 214], [854, 214]]);

  // Relay, one per AWS Region where the edge runs
  for (const o of [16, 8]) d.rect(1110 + o, 140 + o, 240, 285, { stroke: C.region, sw: 1, fill: C.paper, opacity: 0.55, dash: '6 4' });
  d.rect(1110, 140, 240, 285, { fill: C.paper });
  d.group(1110, 140, 240, 285, { kind: 'region', label: 'Relay', sub: 'per Region' });
  d.node(1170, 190, { icon: 'sqs', label: 'Queue', sub: 'SQS standard' });
  d.node(1290, 190, { icon: 'lambda', label: 'Relay', sub: 'forwards', marks: TS });
  d.arrow([[1196, 214], [1264, 214]], { color: C.async, dash: '6 4' });

  // Primary Region
  d.group(650, 470, 700, 430, { kind: 'region', label: 'Seoul · ap-northeast-2', sub: 'primary · Event Functions, where v1 runs' });
  d.node(1290, 515, { icon: 'lambda', label: 'Command', sub: ['settle due · apply', 'dual-submit rules'], marks: TS });
  d.node(720, 690, { icon: 'apigateway', label: 'HTTP API', sub: ['GetGameView', 'GetOrderStatus', 'ExchangeSignals'] });
  d.node(900, 630, { icon: 'lambda', label: 'View · Status', sub: ['settle due · read', 'issue tickets'], marks: TS });
  d.node(900, 775, { icon: 'lambda', label: 'Signaling', sub: 'pair devices', marks: TS });
  d.node(1290, 770, { icon: 'cloudwatch', label: 'Alarms', sub: ['queue age · errors', 'replays · voids'], size: 40, labelSize: 12 });
  d.arrow([[744, 706], [810, 706], [810, 654], [874, 654]]);
  d.arrow([[744, 722], [810, 722], [810, 799], [874, 799]]);

  // ── Supabase ───────────────────────────────────────────────────────────────
  d.group(1420, 470, 195, 430, { kind: 'generic', label: 'Supabase', sub: 'Seoul', icon: 'tech/supabase' });
  d.node(1518, 600, { icon: 'tech/postgresql', label: 'PostgreSQL', sub: ['orders · holds', 'lands · cash', 'activity'] });

  // ── Flows ──────────────────────────────────────────────────────────────────
  d.arrow([[290, 354], [404, 354]], { step: 1, at: 0.22, label: 'HTTPS', labelDy: -6 });
  d.arrow([[456, 346], [540, 346], [540, 264], [694, 264]], { labelAt: [540, 305] });
  d.step(2, 540, 305);
  d.text(558, 309, 'on request', { size: 12, weight: 600, cls: 'arrow-label' });
  d.arrow([[906, 214], [1144, 214]], { color: C.async, step: 3, at: 0.5, label: 'SendMessage' });
  d.arrow([[1290, 296], [1290, 509]], { step: 4, at: 0.45, label: ['Invoke', 'sync'] });
  d.arrow([[1316, 539], [1518, 539], [1518, 594]], { color: C.data, step: 5, labelAt: [1462, 539], label: 'TLS', labelDy: -6 });
  d.arrow([[456, 366], [500, 366], [500, 714], [694, 714]], { step: 6, at: 0.5, label: 'fixed origin' });
  d.arrow([[946, 654], [1450, 654], [1450, 624], [1492, 624]], { color: C.data, step: 7, at: 0.9 });
  d.arrow([[946, 799], [1000, 799], [1000, 660]], { color: C.data });

  return d;
}
