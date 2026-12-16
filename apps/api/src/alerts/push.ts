import { LOCAL_TOKEN_PREFIX } from '@wandapay/shared';
import { createSign } from 'node:crypto';

export interface Push {
  token: string;
  title: string;
  body: string;
  /** Strings only: this is what a notification tap carries to the app. */
  data: Record<string, string>;
}

/** The phone no longer exists or has revoked its token: its alerts should go. */
export type PushResult = 'sent' | 'gone' | 'failed';

export interface Notifier {
  /** False when there are no credentials, so alerts are kept but nothing is sent. */
  configured: boolean;
  send(push: Push): Promise<PushResult>;
}

export const silentNotifier: Notifier = {
  configured: false,
  send: () => Promise.resolve('failed'),
};

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** Reads the Firebase service account JSON from an env var. Null when unset. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw) return null;
  let parsed: Partial<ServiceAccount>;
  try {
    parsed = JSON.parse(raw) as Partial<ServiceAccount>;
  } catch {
    throw new Error('FCM_SERVICE_ACCOUNT must be the service account JSON');
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error('FCM_SERVICE_ACCOUNT is missing project_id, client_email or private_key');
  }
  return parsed as ServiceAccount;
}

const base64Url = (value: Buffer | string) => Buffer.from(value).toString('base64url');

/** Sends through Firebase Cloud Messaging's HTTP v1 API. */
export function createFcmNotifier(
  account: ServiceAccount,
  options: { fetch?: typeof fetch; now?: () => number } = {},
): Notifier {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  let access: { token: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    if (access && access.expiresAt > now() + 60_000) return access.token;
    const issued = Math.floor(now() / 1000);
    const claims = base64Url(
      JSON.stringify({
        iss: account.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: issued,
        exp: issued + 3600,
      }),
    );
    const unsigned = `${base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${claims}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key);
    const response = await doFetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${base64Url(signature)}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!response.ok || !body.access_token) throw new Error('Google refused the service account');
    access = { token: body.access_token, expiresAt: now() + (body.expires_in ?? 3600) * 1000 };
    return access.token;
  }

  return {
    configured: true,
    async send(push) {
      try {
        const response = await doFetch(
          `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
          {
            method: 'POST',
            headers: {
              authorization: `Bearer ${await accessToken()}`,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token: push.token,
                notification: { title: push.title, body: push.body },
                data: push.data,
                android: { priority: 'HIGH', notification: { channel_id: 'alerts' } },
              },
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        if (response.ok) return 'sent';
        // FCM answers 404 UNREGISTERED, or 400 INVALID_ARGUMENT, for a token that is dead.
        return response.status === 404 || response.status === 400 ? 'gone' : 'failed';
      } catch {
        return 'failed';
      }
    },
  };
}

/** Nothing is sent to a phone with no push service: it reads its fired alerts and tells the user. */
export function skipLocalDevices(notifier: Notifier): Notifier {
  return {
    configured: notifier.configured,
    send: async (push) =>
      push.token.startsWith(LOCAL_TOKEN_PREFIX) ? 'sent' : notifier.send(push),
  };
}
