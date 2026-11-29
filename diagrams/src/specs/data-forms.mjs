import { C, Diagram, textWidth } from '../lib.mjs';

// Who makes, carries, opens and reads each piece of data, and in what form it travels.
const ROLE = {
  makes: { text: 'makes', fill: C.ink, color: C.paper },
  reads: { text: 'reads', fill: '#E6F4EA', color: C.good, stroke: C.good },
  verifies: { text: 'verifies', fill: '#E8F1FB', color: C.data, stroke: C.data },
  opens: { text: 'opens', fill: '#FBF3E0', color: C.sealed, stroke: C.sealed },
  sealed: { text: 'holds, cannot read', fill: '#2A2418', color: '#F5D48A' },
  carries: { text: 'carries', fill: C.wash, color: C.muted, stroke: C.rule },
  never: { text: 'never sees', fill: C.paper, color: C.bad, stroke: '#F3B8B2' },
};
const FORM = {
  clear: { icon: 'gen-document', label: 'Clear' },
  signed: { icon: 'gen-credentials', label: 'Signed' },
  sealed: { icon: 'gen-ssl-padlock', label: 'Encrypted' },
};

export default function build() {
  const d = new Diagram({
    name: 'data-forms',
    width: 1500,
    height: 900,
    title: 'What travels, and in what form',
    subtitle: 'Each row is one piece of data. A future outcome is encrypted until the player submits the action that reveals it.',
    desc: 'A grid of nine kinds of data against five parties: view handler, client, Intake, relay and command handler. Each cell says whether that party makes, reads, verifies, opens, carries or never sees the item, and the second column says whether it travels clear, signed or encrypted.',
  });
  const cols = [
    { label: 'View handler', sub: 'Seoul', icon: 'lambda' },
    { label: 'Client', sub: 'web or native', icon: 'gen-mobile-client' },
    { label: 'Intake', sub: 'Lambda@Edge', icon: 'lambda' },
    { label: 'Relay', sub: 'SQS + function', icon: 'sqs' },
    { label: 'Command handler', sub: 'Seoul', icon: 'lambda' },
  ];
  const rows = [
    ['Snapshot', 'cash, position, shares, revision', 'signed', 'Ed25519 by Seoul', ['makes', 'reads', 'verifies', null, 'reads']],
    ['Offer', 'stop, sale or stock, price, inputs', 'signed', 'Ed25519 by Seoul', ['makes', 'reads', 'verifies', null, 'verifies']],
    ['Roll or flip ticket', 'dice, landing, effect, feed item', 'sealed', 'AES-256-GCM, one fixed size', ['makes', 'sealed', 'opens', null, null]],
    ['Opened result', 'what the ticket held', 'clear', 'in the TakeAction reply', [null, 'reads', 'makes', null, null]],
    ['Receipt', 'decision point, Intake time, cooldown', 'signed', 'HMAC-SHA-256 by Intake', ['carries', 'carries', 'makes', 'carries', 'verifies']],
    ['Pending change', 'spend or trade before Seoul confirms', 'clear', 'from the signed offer', [null, 'reads', 'makes', null, null]],
    ['Order', 'what Seoul must apply', 'clear', 'JSON; SQS encrypts at rest; IAM', [null, 'never', 'makes', 'carries', 'reads']],
    ['Committed result', 'feed items, activity summary, order states', 'clear', 'in GetGameView, GetOrderStatus', ['makes', 'reads', null, null, 'makes']],
    ['Push', 'generic title and body', 'sealed', 'Web Push encryption, RFC 8291', [null, 'reads', null, null, 'makes']],
  ];

  const X0 = 40;
  const itemW = 330;
  const formW = 250;
  const cx0 = X0 + itemW + formW;
  const colW = (1460 - cx0) / cols.length;
  const head = 110;
  cols.forEach((c, i) => {
    const cx = cx0 + colW * i + colW / 2;
    d.icon(c.icon, cx - 16, head, 32);
    d.text(cx, head + 50, c.label, { size: 13, weight: 700, anchor: 'middle' });
    d.text(cx, head + 66, c.sub, { size: 12, fill: C.muted, anchor: 'middle' });
  });
  d.text(X0, head + 66, 'Data', { size: 13, weight: 700 });
  d.text(X0 + itemW, head + 66, 'Form on the wire', { size: 13, weight: 700 });

  const RH = 64;
  const top = head + 84;
  rows.forEach(([name, what, form, how, cells], r) => {
    const y = top + r * RH;
    if (r % 2 === 0) d.rect(X0 - 8, y, 1428, RH, { fill: C.wash });
    d.text(X0, y + 28, name, { size: 14, weight: 700 });
    d.text(X0, y + 47, what, { size: 12, fill: C.muted });
    const f = FORM[form];
    d.icon(f.icon, X0 + itemW, y + 14, 24);
    d.text(X0 + itemW + 32, y + 31, f.label, { size: 13, weight: 700, fill: form === 'sealed' ? C.sealed : form === 'signed' ? C.data : C.ink });
    d.text(X0 + itemW, y + 52, how, { size: 11.5, fill: C.muted });
    cells.forEach((role, i) => {
      if (!role) return;
      const R = ROLE[role];
      const cx = cx0 + colW * i + colW / 2;
      const w = textWidth(R.text, 11.5, 700) + 18;
      d.rect(cx - w / 2, y + 20, w, 24, { fill: R.fill, rx: 12, stroke: R.stroke || 'none' });
      d.text(cx, y + 36, R.text, { size: 11.5, weight: 700, fill: R.color, anchor: 'middle', cls: 'pill' });
    });
  });
  const by = top + rows.length * RH + 30;
  d.text(X0, by, 'Keys: the ticket key encrypts in Seoul and decrypts in Intake. Intake and the command handler share the receipt key. Seoul signs snapshots and offers; Intake holds only the public key.', { size: 12, fill: C.muted });
  d.text(X0, by + 18, 'Wire format: Connect RPC with binary Protobuf. Tickets and signatures travel as opaque bytes.', { size: 12, fill: C.muted });
  d.height = by + 40;
  return d;
}
