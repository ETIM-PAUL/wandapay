import { Text } from '@/components/typography';

import { Card, text } from '@/components/screen';
import { useWallet } from '@/features/wallet/wallet-provider';

import { usePerks } from './use-perks';

/** Shown only to a Seeker Genesis Token holder; everyone else sees nothing. */
export function PerksCard() {
  const { account } = useWallet();
  const { data } = usePerks(account?.address);
  if (!data?.genesis) return null;
  return (
    <Card>
      <Text style={text.heading}>Seeker Genesis perks</Text>
      {data.perks.map((perk) => (
        <Text key={perk} style={text.body}>
          ✓ {perk}
        </Text>
      ))}
    </Card>
  );
}
