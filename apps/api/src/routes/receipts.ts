import type { FastifyInstance } from 'fastify';

import { receiptJson, receiptSvg } from '../receipts/metadata';
import type { ReceiptService } from '../receipts/service';

/** The pages a wallet fetches to show a receipt NFT. They only show what the chain already says. */
export function receiptRoutes(app: FastifyInstance, receipts: ReceiptService, baseUrl: string) {
  app.get<{ Params: { file: string } }>('/v1/receipts/:file', async (request, reply) => {
    const match = /^([1-9A-HJ-NP-Za-km-z]{60,90})\.(json|svg)$/.exec(request.params.file);
    const receipt = match ? await receipts.get(match[1]!) : undefined;
    if (!match || !receipt) return reply.code(404).send({ error: 'No such receipt' });
    reply.header('cache-control', 'public, max-age=300');
    if (match[2] === 'svg') return reply.type('image/svg+xml').send(receiptSvg(receipt));
    return receiptJson(receipt, baseUrl);
  });
}
