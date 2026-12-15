import {
  isSolanaAddress,
  MAX_PLANS_PER_DEVICE,
  PRICE_ATTRIBUTION,
  RECURRING_EVERY_DAYS,
  type CreatePlanRequest,
  type PlansResponse,
  type RecurringPlan,
  WHATIF_DAYS,
  WHATIF_MODES,
  type WhatIfDays,
  type WhatIfMode,
  type WhatIfResponse,
} from '@wandapay/shared';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

import type { Notifier } from '../alerts/push';
import { deviceKey } from '../alerts/store';
import { CoinGeckoError } from '../coingecko/client';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { LocalPrices } from '../pricing/local-price';
import type { PlanStore, StoredPlan } from '../recurring/store';
import { NoHistory, type WhatIfService } from '../whatif/service';

const DEVICE_HEADER = 'x-device-token';

const publicPlan = ({ device: _d, deviceToken: _t, ...plan }: StoredPlan): RecurringPlan => plan;

export function whatIfRoutes(
  app: FastifyInstance,
  whatIf: WhatIfService,
  plans: PlanStore,
  prices: LocalPrices,
  notifier: Notifier,
) {
  const tokenOf = (value: unknown) =>
    typeof value === 'string' && value.length >= 20 && value.length <= 4096 ? value : null;

  app.get<{
    Params: { mint: string };
    Querystring: { mode?: string; amount?: string; days?: string };
  }>('/v1/tokens/:mint/whatif', async (request, reply) => {
    const { mint } = request.params;
    const mode = (request.query.mode ?? 'hold') as WhatIfMode;
    const days = Number(request.query.days ?? 365) as WhatIfDays;
    const amount = Number(request.query.amount);
    if (
      !isSolanaAddress(mint) ||
      !WHATIF_MODES.includes(mode) ||
      !WHATIF_DAYS.includes(days) ||
      !(amount > 0) ||
      amount > 1e12
    ) {
      return reply.code(400).send({ error: 'Give an amount, a mode and 90, 180 or 365 days' });
    }
    try {
      const rate = await prices.usdRate(request.currency);
      // The amount is in the user's currency; the maths runs in dollars.
      const { symbol, result } = await whatIf.run({
        mint,
        mode,
        days,
        amountUsd: amount / rate.rate,
      });
      const response: WhatIfResponse = {
        ...rate,
        mint,
        symbol,
        days,
        result,
        attribution: PRICE_ATTRIBUTION,
      };
      return response;
    } catch (error) {
      if (error instanceof NoHistory) return reply.code(404).send({ error: error.message });
      if (error instanceof UnsupportedCurrencyError) {
        return reply.code(422).send({ error: error.message });
      }
      if (error instanceof CoinGeckoError) {
        request.log.warn(error.message);
        return reply.code(502).send({ error: 'We could not load price history. Try again soon.' });
      }
      throw error;
    }
  });

  app.post<{ Body: CreatePlanRequest & { amount?: number } }>(
    '/v1/recurring',
    async (request, reply) => {
      const body = request.body ?? ({} as Partial<CreatePlanRequest>);
      const deviceToken = tokenOf(body.deviceToken);
      if (
        !deviceToken ||
        !isSolanaAddress(body.mint) ||
        typeof body.symbol !== 'string' ||
        body.symbol.length < 1 ||
        body.symbol.length > 20 ||
        typeof body.amountUsd !== 'number' ||
        !(body.amountUsd > 0) ||
        body.amountUsd > 100_000 ||
        !RECURRING_EVERY_DAYS.includes(body.everyDays)
      ) {
        return reply.code(400).send({ error: 'That plan is not valid' });
      }
      const device = deviceKey(deviceToken);
      const mine = (await plans.all()).filter((plan) => plan.device === device);
      if (mine.length >= MAX_PLANS_PER_DEVICE) {
        return reply.code(422).send({
          error: `You can keep ${MAX_PLANS_PER_DEVICE} recurring buys. Delete one first.`,
        });
      }
      const now = Date.now();
      const plan = await plans.add({
        id: randomUUID(),
        mint: body.mint,
        symbol: body.symbol,
        amountUsd: body.amountUsd,
        everyDays: body.everyDays,
        // The first reminder is right away: "Start it now".
        nextAt: now,
        createdAt: now,
        device,
        deviceToken,
      });
      return reply.code(201).send(publicPlan(plan));
    },
  );

  app.get('/v1/recurring', async (request, reply) => {
    const deviceToken = tokenOf(request.headers[DEVICE_HEADER]);
    if (!deviceToken) return reply.code(400).send({ error: "Send this phone's push token" });
    const device = deviceKey(deviceToken);
    try {
      const rate = await prices.usdRate(request.currency);
      const response: PlansResponse = {
        ...rate,
        plans: (await plans.all()).filter((plan) => plan.device === device).map(publicPlan),
        pushConfigured: notifier.configured,
      };
      return response;
    } catch (error) {
      if (error instanceof UnsupportedCurrencyError) {
        return reply.code(422).send({ error: error.message });
      }
      throw error;
    }
  });

  app.delete<{ Params: { id: string } }>('/v1/recurring/:id', async (request, reply) => {
    const deviceToken = tokenOf(request.headers[DEVICE_HEADER]);
    if (!deviceToken) return reply.code(400).send({ error: "Send this phone's push token" });
    const removed = await plans.remove(request.params.id, deviceKey(deviceToken));
    return reply.code(removed ? 204 : 404).send();
  });
}
