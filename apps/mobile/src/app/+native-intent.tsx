import { routeForIncoming } from '@/features/links/incoming';

/** Called by the router for every link that opens the app, before it picks a screen. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return routeForIncoming(path);
}
