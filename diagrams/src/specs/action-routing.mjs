import { C, Diagram, FONT, textWidth } from '../lib.mjs';

/** A procedure name set in monospace on a light chip, with a one-line purpose beneath. */
function rpc(d, x, y, name, purpose) {
  const w = 214;
  d.rect(x, y - 17, w, 28, { fill: C.wash, stroke: C.rule, rx: 6 });
  d.add(
    `<text x="${x + 12}" y="${y + 2}" font-family="ui-monospace, 'SF Mono', Menlo, monospace" font-size="13" font-weight="600" fill="${C.ink}" class="label">${name}</text>`,
  );
  d.text(x + 12, y + 28, purpose, { size: 12, fill: C.muted });
  void FONT;
  void textWidth;
  return { right: x + w, y: y - 3 };
}

export default function build() {
  const d = new Diagram({
    name: 'action-routing',
    width: 1650,
    height: 730,
    title: 'Player API · where each procedure runs',
    subtitle: 'TakeAction runs on Lambda@Edge near the player and queues in its own Region. Three procedures run as Event Functions in Seoul.',
    desc: 'TakeAction is answered by Intake on Lambda@Edge, which sends the order to the relay queue in its Region; the relay forwards it to the command handler in Seoul. GetGameView, GetOrderStatus and ExchangeSignals go to the fixed origin in Seoul.',
  });
  const TS = ['node-alt', 'typescript'];

  d.node(85, 330, { icon: 'gen-mobile-client', label: 'Client', sub: 'web · native' });

  const a = rpc(d, 170, 240, 'TakeAction', 'roll, flip or choice');
  const c = rpc(d, 170, 420, 'GetGameView', 'load, refill tickets');
  const e = rpc(d, 170, 500, 'GetOrderStatus', 'follow one order');
  const f = rpc(d, 170, 580, 'ExchangeSignals', 'presence and pairing');
  for (const r of [a, c, e, f]) d.line(r.right, r.y, 410, r.y, { stroke: C.ink, sw: 1.6 });
  d.line(410, c.y, 410, f.y, { stroke: C.ink, sw: 1.6 });

  d.group(450, 100, 990, 600, { kind: 'cloud', label: 'AWS Cloud' });
  d.node(530, 330, { icon: 'cloudfront', label: 'CloudFront', sub: ['one behavior', 'per procedure'] });
  d.arrow([[410, a.y], [470, a.y], [470, 346], [504, 346]]);
  d.arrow([[410, 497], [470, 497], [470, 362], [504, 362]]);

  // Edge
  for (const o of [14, 7]) d.rect(700 + o, 140 + o, 330, 230, { stroke: C.faint, sw: 1, fill: C.paper, opacity: 0.55 });
  d.rect(700, 140, 330, 230, { fill: C.paper });
  d.group(700, 140, 330, 230, { kind: 'generic', label: 'Edge', sub: 'Lambda@Edge · origin request' });
  d.node(780, 215, { icon: 'res-edge', label: 'Edge location' });
  d.node(950, 215, { icon: 'lambda', label: 'Intake', sub: 'TakeAction', marks: TS });
  d.arrow([[806, 239], [924, 239]]);

  // Relay, in the Region the edge function ran in
  for (const o of [14, 7]) d.rect(1070 + o, 140 + o, 330, 230, { stroke: C.region, sw: 1, fill: C.paper, opacity: 0.55, dash: '6 4' });
  d.rect(1070, 140, 330, 230, { fill: C.paper });
  d.group(1070, 140, 330, 230, { kind: 'region', label: 'Relay', sub: 'same Region as the edge' });
  d.node(1150, 215, { icon: 'sqs', label: 'Queue', sub: 'SQS standard' });
  d.node(1310, 215, { icon: 'lambda', label: 'Relay', sub: 'forwards', marks: TS });
  d.arrow([[976, 239], [1124, 239]], { color: C.async });
  d.arrow([[1176, 239], [1284, 239]], { color: C.async, dash: '6 4' });

  // Seoul
  d.group(700, 420, 700, 260, { kind: 'region', label: 'Seoul · ap-northeast-2', sub: 'Event Functions' });
  d.node(790, 520, { icon: 'apigateway', label: 'HTTP API' });
  d.node(990, 460, { icon: 'lambda', label: 'View handler', sub: 'GetGameView · GetOrderStatus', marks: TS });
  d.node(990, 570, { icon: 'lambda', label: 'Signaling', sub: 'ExchangeSignals', marks: TS });
  d.node(1310, 500, { icon: 'lambda', label: 'Command handler', sub: 'from relays only', marks: TS });
  d.arrow([[816, 536], [890, 536], [890, 484], [964, 484]]);
  d.arrow([[816, 552], [890, 552], [890, 594], [964, 594]]);

  d.arrow([[556, 346], [652, 346], [652, 239], [754, 239]], { label: 'trigger', labelAt: [590, 290], anchor: 'start', labelDy: 0 });
  d.arrow([[556, 362], [652, 362], [652, 544], [764, 544]], { label: 'HTTP API', labelAt: [582, 470], anchor: 'start', labelDy: 0 });

  // Relay hands the order to Seoul
  d.arrow([[1310, 300], [1310, 494]], { label: 'Invoke · sync', labelAt: [1320, 400], anchor: 'start', labelDy: 0 });

  // Database
  d.group(1470, 420, 150, 260, { kind: 'generic', label: 'Supabase', icon: 'tech/supabase' });
  d.node(1545, 510, { icon: 'tech/postgresql', label: 'PostgreSQL' });
  d.arrow([[1336, 524], [1500, 524], [1500, 534], [1519, 534]], { color: C.data });
  d.arrow([[1016, 484], [1180, 484], [1180, 640], [1440, 640], [1440, 546], [1519, 546]], { color: C.data });

  return d;
}
