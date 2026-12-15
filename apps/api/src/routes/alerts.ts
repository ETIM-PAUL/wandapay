import {
  ALERT_KINDS,
  type Alert,
  type AlertsResponse,
  type CreateAlertRequest,
  isSolanaAddress,
  MAX_ALERTS_PER_DEVICE,
} from '@wandapay/shared';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

import { deviceKey, type AlertStore, type StoredAlert } from '../alerts/store';
import type { Notifier } from '../alerts/push';

/** The phone's push token travels in a header, so it stays out of URLs and logs. */
const DEVICE_HEADER = 'x-device-token';

const publicAlert = ({ device: _device, deviceToken: _token, ...alert }: StoredAlert): Alert =>
  alert;

export function alertRoutes(app: FastifyInstance, store: AlertStore, notifier: Notifier) {
  const tokenOf = (header: unknown) =>
    typeof header === 'string' && header.length >= 20 && header.length <= 4096 ? header : null;

  app.post<{ Body: CreateAlertRequest }>('/v1/alerts', async (request, reply) => {
    const body = request.body ?? ({} as Partial<CreateAlertRequest>);
    const deviceToken = tokenOf(body.deviceToken);
    if (
      !deviceToken ||
      !isSolanaAddress(body.mint) ||
      !ALERT_KINDS.includes(body.kind) ||
      typeof body.symbol !== 'string' ||
      body.symbol.length < 1 ||
      body.symbol.length > 20 ||
      typeof body.threshold !== 'number' ||
      !Number.isFinite(body.threshold) ||
      body.threshold <= 0 ||
      (body.kind === 'holders_above' && body.threshold > 100)
    ) {
      return reply.code(400).send({ error: 'That alert is not valid' });
    }
    const device = deviceKey(deviceToken);
    const mine = (await store.all()).filter(
      (alert) => alert.device === device && alert.firedAt === undefined,
    );
    if (mine.length >= MAX_ALERTS_PER_DEVICE) {
      return reply.code(422).send({
        error: `You can keep ${MAX_ALERTS_PER_DEVICE} alerts at a time. Delete one first.`,
      });
    }
    const alert = await store.add({
      id: randomUUID(),
      mint: body.mint,
      symbol: body.symbol,
      kind: body.kind,
      threshold: body.threshold,
      createdAt: Date.now(),
      device,
      deviceToken,
    });
    return reply.code(201).send(publicAlert(alert));
  });

  app.get('/v1/alerts', async (request, reply) => {
    const deviceToken = tokenOf(request.headers[DEVICE_HEADER]);
    if (!deviceToken) return reply.code(400).send({ error: "Send this phone's push token" });
    const device = deviceKey(deviceToken);
    const response: AlertsResponse = {
      alerts: (await store.all())
        .filter((alert) => alert.device === device)
        .map(publicAlert)
        .sort((a, b) => b.createdAt - a.createdAt),
      pushConfigured: notifier.configured,
    };
    return response;
  });

  app.delete<{ Params: { id: string } }>('/v1/alerts/:id', async (request, reply) => {
    const deviceToken = tokenOf(request.headers[DEVICE_HEADER]);
    if (!deviceToken) return reply.code(400).send({ error: "Send this phone's push token" });
    const removed = await store.remove(request.params.id, deviceKey(deviceToken));
    return removed ? reply.code(204).send() : reply.code(404).send({ error: 'No such alert' });
  });
}
