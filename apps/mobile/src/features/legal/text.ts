export type LegalDoc = 'privacy' | 'terms';

export interface LegalSection {
  heading: string;
  body: string;
}

export const LEGAL_UPDATED = '15 December 2026';

export const LEGAL: Record<LegalDoc, { title: string; sections: LegalSection[] }> = {
  privacy: {
    title: 'Privacy policy',
    sections: [
      {
        heading: 'What Wandapay is',
        body: 'Wandapay is a non-custodial wallet companion for Solana. It never holds your money and never sees your private keys: your wallet app keeps them and signs every transaction.',
      },
      {
        heading: 'What we receive',
        body: 'To show your portfolio, the app sends your public wallet address to our server. Public addresses are visible on the blockchain to anyone. We also receive the token addresses you look up, your chosen display currency, and the details of a swap or payment you ask us to prepare.',
      },
      {
        heading: 'What we store',
        body: 'If you turn on alerts, Moments or recurring-buy reminders, we store your phone’s push token, the wallet address you chose and the rules you set, so we can notify you. If you use Shop, we store the charges you create and the wallet that receives payment. Receipts and loyalty stamps are recorded on the blockchain, which is public and permanent. We keep short-lived caches of market data. We count how many different phones use the service each day using a short hash kept only in memory.',
      },
      {
        heading: 'What we do not collect',
        body: 'Private keys, seed phrases, passwords, contacts, photos or your location. The camera is used only to read codes on your phone. Photos are not kept. The fingerprint or screen lock only confirms it is you: we never receive your fingerprint.',
      },
      {
        heading: 'Who else sees data',
        body: 'Market data comes from CoinGecko, swap routes from Jupiter and blockchain data from Solana nodes. Push notifications go through Google Firebase. These providers receive the requests needed to do their part, such as a token address or a wallet address, and have their own policies. We do not sell your data or use it for advertising.',
      },
      {
        heading: 'Your choices',
        body: 'You can delete alerts, recurring buys and Moments in the app at any time, and disconnect your wallet. To have stored data removed, contact us using the details below. Information already on the blockchain cannot be deleted.',
      },
      {
        heading: 'Children',
        body: 'Wandapay is not for people under 18.',
      },
      {
        heading: 'Changes',
        body: 'We will update this page when practices change and show the date at the top.',
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    sections: [
      {
        heading: 'Not financial advice',
        body: 'Wandapay shows data and tools. Nothing in the app is financial, investment, legal or tax advice. The safety verdict is a guide built from public data. It can be wrong, and a token marked safe can still lose all its value. Past prices, What If numbers and Rewind figures do not predict the future.',
      },
      {
        heading: 'Your wallet, your responsibility',
        body: 'You approve and sign every transaction in your own wallet. Check the amounts shown before you sign. Blockchain transactions cannot be reversed. You are responsible for your wallet, your device and your decisions.',
      },
      {
        heading: 'Risks',
        body: 'Crypto assets are volatile and you can lose everything you put in. Swaps can be affected by price movement, slippage and low liquidity. Prices shown may be delayed or approximate, especially when converted to your local currency.',
      },
      {
        heading: 'Payments and shops',
        body: 'Shops that use Wandapay receive USDC. Receipts and stamps are digital records, not tax invoices. Wandapay is not a party to the sale between shop and customer and does not handle refunds or disputes.',
      },
      {
        heading: 'Availability',
        body: 'The service is provided as is. Data providers and networks can fail, so features may be late, wrong or unavailable. We are not liable for losses from using, or being unable to use, the app, to the fullest extent the law allows.',
      },
      {
        heading: 'Using the service fairly',
        body: 'Do not misuse the service, try to break it, or use it for anything unlawful. We may limit or stop access to protect the service.',
      },
      {
        heading: 'Data credit',
        body: 'Market data by CoinGecko API.',
      },
    ],
  },
};
