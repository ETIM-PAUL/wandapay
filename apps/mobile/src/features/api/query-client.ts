import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

/**
 * A phone in a pocket should not poll. React Query on React Native has no page-visibility, so
 * this tells it when the app is in the foreground: refetching and polling stop in the background
 * and one refresh runs on return. It is what keeps CoinGecko calls per user low.
 */
export function watchAppState(): () => void {
  const onChange = (status: string | null | undefined) =>
    focusManager.setFocused(status === 'active');
  onChange(AppState.currentState);
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Answers come from the server's cache, so a short wait costs nothing and saves calls.
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: true,
      },
    },
  });
}
