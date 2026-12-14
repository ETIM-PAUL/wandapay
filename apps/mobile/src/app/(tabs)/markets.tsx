import { router } from 'expo-router';
import { useCallback } from 'react';

import { Screen } from '@/components/screen';
import { TokenSearch } from '@/features/token/search';

export default function Markets() {
  const openToken = useCallback(
    (mint: string) => router.push({ pathname: '/token/[mint]', params: { mint } }),
    [],
  );

  return (
    <Screen>
      <TokenSearch onOpen={openToken} />
    </Screen>
  );
}
