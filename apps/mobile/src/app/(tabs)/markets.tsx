import { router } from 'expo-router';
import { useCallback } from 'react';

import { Screen } from '@/components/screen';
import { LookupCard, useTokenLookup } from '@/features/token/lookup';

export default function Markets() {
  const openToken = useCallback(
    (mint: string) => router.push({ pathname: '/token/[mint]', params: { mint } }),
    [],
  );
  const lookup = useTokenLookup(openToken);

  return (
    <Screen>
      <LookupCard lookup={lookup} title="Check any Solana token" />
    </Screen>
  );
}
