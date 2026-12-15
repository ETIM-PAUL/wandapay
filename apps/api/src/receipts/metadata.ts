/** What a receipt says. Built from the chain's record of the payment, never from the app's word. */
export interface ReceiptFacts {
  signature: string;
  payer: string;
  merchant: string;
  /** USDC the shop received. */
  usdc: string;
  label: string | null;
  fiat: { currency: string; amount: number } | null;
  /** UNIX time in seconds. */
  time: number;
  /** Which stamp this payment earned, when the shop runs a loyalty card. */
  stamp: { number: number; of: number } | null;
}

const escapeXml = (value: string) =>
  value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

export function fiatText(facts: ReceiptFacts): string {
  if (!facts.fiat) return `${facts.usdc} USDC`;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: facts.fiat.currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: facts.fiat.amount % 1 === 0 ? 0 : 2,
  }).format(facts.fiat.amount);
}

/** On-chain name: at most 32 characters. */
export function receiptName(facts: ReceiptFacts): string {
  const shop = (facts.label ?? short(facts.merchant)).slice(0, 18);
  return `${shop} receipt`.slice(0, 32);
}

export function stampText(facts: ReceiptFacts): string | null {
  if (!facts.stamp) return null;
  const { number, of } = facts.stamp;
  return number >= of ? `Stamp ${of} of ${of}: free item earned` : `Stamp ${number} of ${of}`;
}

/** The off-chain JSON a wallet shows for the NFT. */
export function receiptJson(facts: ReceiptFacts, baseUrl: string) {
  const attributes = [
    { trait_type: 'Shop', value: facts.label ?? short(facts.merchant) },
    { trait_type: 'Paid', value: fiatText(facts) },
    { trait_type: 'USDC received', value: facts.usdc },
    { trait_type: 'Date', value: new Date(facts.time * 1000).toISOString().slice(0, 10) },
    ...(stampText(facts) ? [{ trait_type: 'Loyalty', value: stampText(facts)! }] : []),
  ];
  return {
    name: receiptName(facts),
    symbol: 'WPAY',
    description: 'A receipt for a payment made with Wandapay.',
    image: `${baseUrl}/v1/receipts/${facts.signature}.svg`,
    external_url: `https://solscan.io/tx/${facts.signature}`,
    attributes,
  };
}

/** A simple receipt card as an SVG image. */
export function receiptSvg(facts: ReceiptFacts): string {
  const stamp = stampText(facts);
  const dots = facts.stamp
    ? Array.from({ length: Math.min(facts.stamp.of, 12) }, (_, index) => {
        const filled = index < Math.min(facts.stamp!.number, facts.stamp!.of);
        return `<circle cx="${60 + index * 28}" cy="330" r="10" fill="${filled ? '#c8ff3d' : 'none'}" stroke="#c8ff3d" stroke-width="2"/>`;
      }).join('')
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
<rect width="400" height="400" rx="28" fill="#0b0d12"/>
<text x="32" y="60" font-family="sans-serif" font-size="16" fill="#9aa3b2">Wandapay receipt</text>
<text x="32" y="130" font-family="sans-serif" font-size="30" font-weight="700" fill="#ffffff">${escapeXml((facts.label ?? short(facts.merchant)).slice(0, 22))}</text>
<text x="32" y="200" font-family="sans-serif" font-size="44" font-weight="800" fill="#c8ff3d">${escapeXml(fiatText(facts))}</text>
<text x="32" y="240" font-family="sans-serif" font-size="16" fill="#9aa3b2">${escapeXml(facts.usdc)} USDC · ${new Date(facts.time * 1000).toISOString().slice(0, 10)}</text>
${stamp ? `<text x="32" y="300" font-family="sans-serif" font-size="16" fill="#ffffff">${escapeXml(stamp)}</text>${dots}` : ''}
<text x="32" y="378" font-family="sans-serif" font-size="11" fill="#9aa3b2">${escapeXml(short(facts.signature))}</text>
</svg>`;
}
