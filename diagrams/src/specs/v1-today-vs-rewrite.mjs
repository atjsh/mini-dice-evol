import { C, Diagram } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'v1-today-vs-rewrite',
    width: 1650,
    height: 600,
    title: 'V1 today · and after the rewrite',
    subtitle: 'The Seoul Event Function and the Supabase database stay. Clients, the API, Lambda@Edge and a relay per Region are new.',
    desc: 'Left: v1, one Event Function in Seoul in front of Supabase PostgreSQL. Right: the rewrite, with CloudFront, Intake on Lambda@Edge, a queue and relay in the edge’s Region, and command and view handlers in Seoul on the same database.',
  });
  const TS = ['node-alt', 'typescript'];

  // ── V1 ────────────────────────────────────────────────────────────────────
  d.group(40, 100, 580, 470, { kind: 'plain', label: 'V1', sub: 'in production' });
  d.node(105, 290, { icon: 'gen-client', label: 'Web', sub: 'React', marks: ['react'] });
  d.group(185, 150, 290, 390, { kind: 'cloud', label: 'AWS Cloud' });
  d.group(200, 200, 260, 320, { kind: 'region', label: 'Seoul' });
  d.node(265, 290, { icon: 'apigateway', label: 'HTTP API', sub: 'REST · JSON' });
  d.node(390, 290, { icon: 'lambda', label: 'Event Function', sub: ['NestJS', 'every request'], marks: TS });
  d.group(495, 200, 110, 320, { kind: 'generic', label: 'Supabase', icon: 'tech/supabase' });
  d.node(550, 290, { icon: 'tech/postgresql', label: 'PostgreSQL', sub: 'Seoul' });
  d.arrow([[131, 314], [239, 314]]);
  d.arrow([[291, 314], [364, 314]]);
  d.arrow([[436, 304], [524, 304]], { color: C.data });

  d.arrow([[628, 335], [662, 335]], { color: C.faint, sw: 3 });

  // ── Rewrite ───────────────────────────────────────────────────────────────
  d.group(670, 100, 940, 470, { kind: 'plain', label: 'Rewrite' });
  d.node(735, 170, { icon: 'gen-client', label: 'Web', marks: ['react'] });
  d.node(735, 290, { icon: 'gen-mobile-client', label: 'Apple', marks: ['swift'] });
  d.node(735, 410, { icon: 'gen-mobile-client', label: 'Android', marks: ['kotlin'] });
  d.line(772, 204, 800, 204, { stroke: C.ink, sw: 1.6 });
  d.line(800, 204, 800, 444, { stroke: C.ink, sw: 1.6 });
  d.line(772, 444, 800, 444, { stroke: C.ink, sw: 1.6 });
  d.arrow([[772, 314], [864, 314]]);

  d.group(825, 150, 590, 400, { kind: 'cloud', label: 'AWS Cloud' });
  d.node(890, 290, { icon: 'cloudfront', label: 'CloudFront', sub: 'Connect RPC' });

  d.group(975, 215, 190, 140, { kind: 'generic', label: 'Lambda@Edge' });
  d.node(1070, 240, { icon: 'lambda', label: 'Intake', sub: 'opens tickets', marks: TS });
  d.group(975, 375, 190, 155, { kind: 'region', label: 'Relay' });
  d.node(1070, 410, { icon: 'sqs', label: 'Queue + relay', sub: 'new · per Region' });

  d.group(1195, 215, 200, 315, { kind: 'region', label: 'Seoul' });
  d.node(1295, 260, { icon: 'lambda', label: 'View handler', sub: 'Event Function', marks: TS });
  d.node(1295, 395, { icon: 'lambda', label: 'Command handler', sub: 'Event Function', marks: TS });

  d.group(1440, 215, 155, 315, { kind: 'generic', label: 'Supabase', icon: 'tech/supabase' });
  d.node(1518, 325, { icon: 'tech/postgresql', label: 'PostgreSQL', sub: 'same database' });

  d.arrow([[916, 314], [945, 314], [945, 264], [1044, 264]]);
  d.arrow([[1082, 334], [1082, 404]], { color: C.async });
  d.arrow([[890, 286], [890, 190], [1295, 190], [1295, 256]], { label: 'game views, order status', at: 0.5 });
  d.arrow([[1096, 434], [1180, 434], [1180, 419], [1269, 419]], { color: C.async, dash: '6 4' });
  d.arrow([[1341, 284], [1465, 284], [1465, 341], [1492, 341]], { color: C.data });
  d.arrow([[1341, 419], [1465, 419], [1465, 357], [1492, 357]], { color: C.data });

  return d;
}
