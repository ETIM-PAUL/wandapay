import type { Notifier } from '../alerts/push';
import type { Cache } from '../cache';
import { deviceKey } from '../alerts/store';
import type { RewindService } from './service';

const KEY = 'rewind:devices';
const YEAR = 365 * 24 * 60 * 60;
/** Wallets checked per pass, so CoinGecko calls stay bounded. */
const MAX_WALLETS = 200;

export interface Registration {
  device: string;
  deviceToken: string;
  wallet: string;
}

/** Phones that asked for Moments and the Sunday Rewind, kept in the cache like alerts. */
export function createRewindDevices(cache: Cache) {
  let queue: Promise<unknown> = Promise.resolve();
  return {
    all: async () => (await cache.get<Registration[]>(KEY)) ?? [],
    register(deviceToken: string, wallet: string) {
      const next = queue.then(async () => {
        const device = deviceKey(deviceToken);
        const others = ((await cache.get<Registration[]>(KEY)) ?? []).filter(
          (entry) => entry.device !== device,
        );
        await cache.set(
          KEY,
          [...others, { device, deviceToken, wallet }].slice(-MAX_WALLETS),
          YEAR,
        );
      });
      queue = next.catch(() => undefined);
      return next;
    },
    unregister(deviceToken: string) {
      const next = queue.then(async () => {
        const device = deviceKey(deviceToken);
        const kept = ((await cache.get<Registration[]>(KEY)) ?? []).filter(
          (entry) => entry.device !== device,
        );
        await cache.set(KEY, kept, YEAR);
      });
      queue = next.catch(() => undefined);
      return next;
    },
  };
}

export type RewindDevices = ReturnType<typeof createRewindDevices>;

/** The week a time falls in, as "2026-W50", so the Sunday push goes out once a week. */
export function weekKey(time: number): string {
  const date = new Date(time);
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.floor((time - start) / (7 * 24 * 60 * 60 * 1000));
  return `${date.getUTCFullYear()}-W${week}`;
}

/** Sunday at or after 17:00 UTC, which is 18:00 in Lagos. */
export const isRewindTime = (time: number) => {
  const date = new Date(time);
  return date.getUTCDay() === 0 && date.getUTCHours() >= 17;
};

export function createRewindWorker(options: {
  devices: RewindDevices;
  rewind: RewindService;
  notifier: Notifier;
  cache: Cache;
  now?: () => number;
  onError?: (error: unknown) => void;
}) {
  const { devices, rewind, notifier, cache } = options;
  const now = options.now ?? Date.now;
  const onError = options.onError ?? (() => undefined);
  let running = false;

  return {
    /** One pass: pushes each new Moment once, and the Sunday Rewind once a week. */
    async check(): Promise<number> {
      if (running || !notifier.configured) return 0;
      running = true;
      let sent = 0;
      try {
        for (const entry of await devices.all()) {
          try {
            if (isRewindTime(now())) {
              const key = `rewind:weekly:${entry.device}:${weekKey(now())}`;
              if (!(await cache.get(key))) {
                await cache.set(key, 1, 14 * 24 * 60 * 60);
                const result = await notifier.send({
                  token: entry.deviceToken,
                  title: 'Your Weekly Rewind is ready',
                  body: 'See your best move and your week in naira.',
                  data: { kind: 'rewind' },
                });
                if (result === 'gone') await devices.unregister(entry.deviceToken);
                else sent++;
              }
            }
            for (const moment of await rewind.moments(entry.wallet)) {
              const key = `rewind:moment:${entry.device}:${moment.key}`;
              if (await cache.get(key)) continue;
              const result = await notifier.send({
                token: entry.deviceToken,
                title: moment.title,
                body: moment.body,
                data: { kind: 'moment', mint: moment.mint },
              });
              if (result === 'sent') {
                await cache.set(key, 1, YEAR);
                sent++;
              } else if (result === 'gone') {
                await devices.unregister(entry.deviceToken);
                break;
              }
            }
          } catch (error) {
            // One wallet that can't be read must not stop the rest.
            onError(error);
          }
        }
        return sent;
      } finally {
        running = false;
      }
    },
  };
}
