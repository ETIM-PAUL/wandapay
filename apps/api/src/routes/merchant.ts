import {
  type Charge,
  type ChargesResponse,
  type CreateChargeRequest,
  isSolanaAddress,
  LOYALTY_RANGE,
  MAX_OPEN_CHARGES,
  USDC_MINT,
} from '@wandapay/shared';
import { getAddressDecoder } from '@solana/kit';
import { randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

import type { Notifier } from '../alerts/push';
import { deviceKey } from '../alerts/store';
import { UnsupportedCurrencyError } from '../coingecko/prices';
import type { ChargeStore, StoredCharge } from '../merchant/store';
import type { LocalPrices } from '../pricing/local-price';

const DEVICE_HEADER = 'x-device-token';
/** Rate drift between the shop's quote and the payer's: pay up to this much less and still be paid. */
const TOLERANCE = 0.97;

const publicCharge = ({
  device: _device,
  deviceToken: _token,
  payout: _payout,
  minUnits: _min,
  ...charge
}: StoredCharge): Charge => charge;

export function merchantRoutes(
  app: FastifyInstance,
  store: ChargeStore,
  prices: LocalPrices,
  notifier: Notifier,
) {
  const tokenOf = (value: unknown) =>
    typeof value === 'string' && value.length >= 20 && value.length <= 4096 ? value : null;

  app.post<{ Body: CreateChargeRequest }>('/v1/merchant/charges', async (request, reply) => {
    const body = request.body ?? ({} as Partial<CreateChargeRequest>);
    const deviceToken = tokenOf(body.deviceToken);
    const { fiat } = body;
    if (
      !deviceToken ||
      !isSolanaAddress(body.payout ?? '') ||
      !fiat ||
      !/^[A-Z]{3}$/.test(fiat.currency) ||
      typeof fiat.amount !== 'number' ||
      !(fiat.amount > 0) ||
      fiat.amount > 1e9 ||
      Math.round(fiat.amount * 100) !== fiat.amount * 100 ||
      (body.label !== undefined && (typeof body.label !== 'string' || body.label.length > 50)) ||
      (body.loyaltyEvery !== undefined &&
        !(
          Number.isInteger(body.loyaltyEvery) &&
          body.loyaltyEvery >= LOYALTY_RANGE.min &&
          body.loyaltyEvery <= LOYALTY_RANGE.max
        ))
    ) {
      return reply.code(400).send({ error: 'That charge is not valid' });
    }
    const device = deviceKey(deviceToken);
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const open = (await store.all()).filter(
      (charge) =>
        charge.device === device && charge.paidAt === undefined && charge.createdAt > cutoff,
    );
    if (open.length >= MAX_OPEN_CHARGES) {
      return reply
        .code(422)
        .send({ error: 'Too many unpaid charges are open. Wait for them to expire.' });
    }

    let rate: number;
    try {
      rate = (await prices.usdRate(fiat.currency)).rate;
    } catch (error) {
      if (error instanceof UnsupportedCurrencyError) {
        return reply.code(422).send({ error: error.message });
      }
      throw error;
    }
    if (!(rate > 0)) return reply.code(422).send({ error: `We have no rate for ${fiat.currency}` });

    // A fresh address nobody holds a key for: it only marks this charge in the payment.
    const reference = getAddressDecoder().decode(randomBytes(32));
    const label = body.label?.trim() || undefined;
    const link =
      `solana:${body.payout}?spl-token=${USDC_MINT}` +
      `&fiat=${fiat.currency}:${fiat.amount}&reference=${reference}` +
      (label ? `&label=${encodeURIComponent(label)}` : '');

    const charge = await store.add({
      id: randomUUID(),
      link,
      reference,
      label: label ?? null,
      fiat,
      loyaltyEvery: body.loyaltyEvery,
      createdAt: Date.now(),
      device,
      deviceToken,
      payout: body.payout!,
      minUnits: String(BigInt(Math.floor((fiat.amount / rate) * TOLERANCE * 1e6))),
    });
    return reply.code(201).send(publicCharge(charge));
  });

  app.get('/v1/merchant/charges', async (request, reply) => {
    const deviceToken = tokenOf(request.headers[DEVICE_HEADER]);
    if (!deviceToken) return reply.code(400).send({ error: "Send this phone's push token" });
    const device = deviceKey(deviceToken);
    const response: ChargesResponse = {
      charges: (await store.all())
        .filter((charge) => charge.device === device)
        .map(publicCharge)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 200),
      pushConfigured: notifier.configured,
    };
    return response;
  });
}
