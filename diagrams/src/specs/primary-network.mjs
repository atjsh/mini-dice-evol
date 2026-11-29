import { C, Diagram } from '../lib.mjs';

export default function build() {
  const d = new Diagram({
    name: 'primary-network',
    width: 1560,
    height: 900,
    title: 'Primary database path · baseline and the fixed-IP option',
    subtitle: 'Lambda reaches Supabase over the public pooler. A VPC is needed only if the database must allowlist source addresses.',
    desc: 'Top: primary Lambdas outside a VPC connect to the Supabase transaction pooler over TLS. Bottom: the optional layout with private subnets, NAT gateways and Elastic IPs in two Availability Zones.',
  });
  const TS = ['node-alt', 'typescript'];

  d.group(40, 100, 1100, 770, { kind: 'cloud', label: 'AWS Cloud' });
  d.group(60, 145, 1060, 705, { kind: 'region', label: 'Seoul · ap-northeast-2', sub: 'primary' });

  // ── Baseline ──────────────────────────────────────────────────────────────
  d.pill(84, 190, 'BASELINE', { fill: C.ink });
  d.text(176, 206, 'Lambda outside a VPC', { size: 13, fill: C.muted });
  d.node(330, 235, { icon: 'lambda', label: 'Command handler', marks: TS });
  d.node(560, 235, { icon: 'lambda', label: 'View handler', marks: TS });
  d.node(790, 235, { icon: 'lambda', label: 'Signaling', marks: TS });
  d.line(330, 228, 330, 212, { stroke: C.data, sw: 1.6 });
  d.line(560, 228, 560, 212, { stroke: C.data, sw: 1.6 });
  d.line(790, 228, 790, 212, { stroke: C.data, sw: 1.6 });
  d.line(330, 212, 1010, 212, { stroke: C.data, sw: 1.6 });
  d.arrow([[1010, 212], [1010, 259], [1262, 259]], { color: C.data, step: 1, at: 0.595 });

  // ── Option: fixed egress addresses ────────────────────────────────────────
  d.pill(84, 352, 'OPTION', { fill: C.vpc });
  d.text(160, 368, 'Lambda in a VPC, for an IP allowlist', { size: 13, fill: C.muted });
  d.group(84, 392, 860, 438, { kind: 'vpc', label: 'VPC', sub: '10.42.0.0/16' });

  const az = (y, name, ip) => {
    d.group(104, y, 820, 178, { kind: 'az', label: `Availability Zone ${name}` });
    d.group(122, y + 36, 380, 126, { kind: 'private', label: 'Private subnet' });
    d.node(215, y + 76, { icon: 'lambda', label: 'Lambda', size: 40, labelSize: 12 });
    const eni = d.node(400, y + 76, { icon: 'res-eni', label: 'Network interface', size: 40, labelSize: 12 });
    d.group(530, y + 36, 376, 126, { kind: 'public', label: 'Public subnet' });
    const nat = d.node(640, y + 76, { icon: 'res-nat', label: 'NAT gateway', size: 40, labelSize: 12 });
    d.pill(730, y + 84, `Elastic IP ${name}`, { fill: C.paper, color: C.ink, stroke: C.publicSubnet });
    d.arrow([[237, y + 96], [378, y + 96]]);
    d.arrow([[422, y + 96], [618, y + 96]]);
    void eni;
    void nat;
    return y + 96;
  };
  const ya = az(432, 'A', 'a');
  const yb = az(628, 'B', 'b');

  const igw = d.node(1030, 590, { icon: 'res-igw', label: ['Internet', 'gateway'], size: 44, labelSize: 12 });
  d.arrow([[662, ya], [690, ya], [690, ya - 34], [960, ya - 34], [960, 604], [1006, 604]]);
  d.arrow([[662, yb], [690, yb], [690, yb + 44], [960, yb + 44], [960, 620], [1006, 620]]);
  void igw;

  // ── Supabase ──────────────────────────────────────────────────────────────
  d.group(1180, 145, 340, 705, { kind: 'generic', label: 'Supabase', sub: 'Seoul', icon: 'tech/supabase' });
  d.node(1290, 235, { icon: 'gen-ssl-padlock', label: 'Transaction pooler', sub: ['shared · port 6543', 'verify-full TLS'] });
  d.node(1290, 470, { icon: 'tech/postgresql', label: 'PostgreSQL', sub: ['no session state', 'no prepared statements'] });
  d.arrow([[1290, 338], [1290, 464]], { color: C.data });
  d.node(1430, 590, { icon: 'gen-shield', label: 'Allowlist', sub: ['Elastic IP A', 'Elastic IP B'] });
  d.arrow([[1054, 612], [1404, 612]], { color: C.data, step: 2, at: 0.3 });
  d.arrow([[1430, 584], [1430, 259], [1318, 259]], { color: C.data });

  return d;
}
