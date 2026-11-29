import { C, Diagram } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'device-sync',
    width: 1490,
    height: 590,
    title: 'Two-device sync · pairing through the primary, snapshots direct',
    subtitle: 'Signaling pairs one player’s two devices. After that, snapshots and hints go device to device.',
    desc: 'A phone and a laptop of one player report presence to Signaling in Seoul through CloudFront, receive a pairing ID, exchange offer, answer and ICE, then open a WebRTC data channel and send snapshots or hints directly. GetGameView is the fallback when there is no channel.',
  });
  const TS = ['node-alt', 'typescript'];
  const PEER = { color: C.peer, dash: '5 4' };
  const label = (x, y, s, color = C.ink, anchor = 'middle') => d.text(x, y, s, { size: 12, weight: 600, fill: color, anchor, cls: 'arrow-label' });

  // ── One player ─────────────────────────────────────────────────────────────
  d.group(40, 100, 480, 450, { kind: 'plain', label: 'One player' });
  const DX = 190; // both devices and the channel between them
  d.node(DX, 158, { icon: 'gen-mobile-client', label: 'Phone', marks: ['swift', 'kotlin'] });
  d.node(DX, 438, { icon: 'gen-client', label: 'Laptop', marks: ['react', 'typescript'] });
  d.arrow([[DX, 236], [DX, 432]], { ...PEER, both: true });
  label(DX + 18, 270, 'WebRTC data channel', C.peer, 'start');
  d.step(4, DX, 310, C.peer);
  label(DX + 18, 314, 'direct channel', C.peer, 'start');
  d.step(5, DX, 362, C.peer);
  label(DX + 18, 366, 'snapshot or hint', C.peer, 'start');
  d.node(96, 316, { icon: 'gen-internet', label: 'STUN', sub: 'find a path', size: 40, labelSize: 12 });
  d.line(120, 336, DX - 6, 336, { stroke: C.faint, dash: '2 4', sw: 1.4 });

  // ── AWS Cloud ──────────────────────────────────────────────────────────────
  d.group(560, 100, 660, 450, { kind: 'cloud', label: 'AWS Cloud' });
  d.node(650, 142, { icon: 'route53', label: 'Route 53' });
  d.node(650, 290, { icon: 'cloudfront', label: 'CloudFront' });
  d.arrow([[650, 220], [650, 284]], { color: C.faint, dash: '4 4' });

  d.group(730, 140, 470, 370, { kind: 'region', label: 'Seoul · ap-northeast-2', sub: 'primary' });
  d.node(820, 290, { icon: 'apigateway', label: 'HTTP API', sub: ['ExchangeSignals', 'GetGameView'] });
  d.node(1020, 190, { icon: 'lambda', label: 'Signaling', sub: 'presence · pairing · signals', marks: TS });
  d.node(1020, 390, { icon: 'lambda', label: 'View handler', sub: 'game view', marks: TS });
  d.arrow([[676, 314], [794, 314]]);
  d.arrow([[846, 306], [910, 306], [910, 214], [994, 214]]);
  d.arrow([[846, 322], [910, 322], [910, 414], [994, 414]]);

  // ── Supabase ───────────────────────────────────────────────────────────────
  d.group(1260, 140, 190, 370, { kind: 'generic', label: 'Supabase', sub: 'Seoul', icon: 'tech/supabase' });
  d.node(1355, 290, { icon: 'tech/postgresql', label: 'PostgreSQL', sub: ['presence', 'pairing · signals', 'game state'] });

  // ── Flows ──────────────────────────────────────────────────────────────────
  // Phone: presence and signals. Laptop: the fallback read.
  d.arrow([[DX + 18, 174], [540, 174], [540, 306], [624, 306]]);
  d.step(1, 296, 174);
  label(296, 156, 'presence, every 10–30 s');
  d.step(3, 444, 174);
  label(444, 156, 'offer · answer · ICE');
  d.arrow([[DX + 30, 454], [540, 454], [540, 322], [624, 322]]);
  d.step(6, 370, 454);
  label(370, 436, 'GetGameView fallback');

  d.arrow([[1046, 206], [1355, 206], [1355, 284]], { color: C.data, step: 2, labelAt: [1140, 206], label: 'pairing ID' });
  d.arrow([[1046, 406], [1290, 406], [1290, 322], [1329, 322]], { color: C.data });

  return d;
}
