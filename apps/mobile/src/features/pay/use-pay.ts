import { useMutation, useQuery } from '@tanstack/react-query';
import type {
  PayOptionsResponse,
  PayQuoteRequest,
  PayQuoteResponse,
  PaySubmitRequest,
  SwapSubmitResponse,
} from '@wandapay/shared';
import { getBase64Decoder, getBase64Encoder } from '@solana/kit';

import { useApi } from '@/features/api/use-api';
import { useWallet } from '@/features/wallet/wallet-provider';

/** Which of the payer's tokens could cover this request, best first. */
export function usePayOptions(request: string, taker: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: ['pay-options', request, taker],
    queryFn: () =>
      api.get<PayOptionsResponse>(
        `/v1/pay/options?request=${encodeURIComponent(request)}&taker=${taker}`,
      ),
    enabled: Boolean(taker),
    retry: 1,
    staleTime: 30_000,
  });
}

export function usePayQuote() {
  const api = useApi();
  return useMutation({
    mutationFn: (body: PayQuoteRequest) => api.post<PayQuoteResponse>('/v1/pay/quote', body),
  });
}

/** Has the wallet sign the quoted payment, then hands it to the server to send and confirm. */
export function usePay() {
  const api = useApi();
  const { signTransaction } = useWallet();
  return useMutation({
    mutationFn: async (quote: PayQuoteResponse): Promise<SwapSubmitResponse> => {
      const signed = await signTransaction(
        new Uint8Array(getBase64Encoder().encode(quote.transaction)),
      );
      const body: PaySubmitRequest = { signedTransaction: getBase64Decoder().decode(signed) };
      try {
        return await api.post<SwapSubmitResponse>('/v1/pay/submit', body);
      } catch {
        // The wallet has signed, so the payment may still land: never call this a plain failure.
        return {
          status: 'unknown',
          message:
            'We could not confirm the payment. It may still go through: check your wallet before paying again.',
        };
      }
    },
  });
}
