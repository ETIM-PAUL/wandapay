import { useMutation } from '@tanstack/react-query';
import type {
  SwapQuoteRequest,
  SwapQuoteResponse,
  SwapSubmitRequest,
  SwapSubmitResponse,
} from '@wandapay/shared';
import { getBase64Decoder, getBase64Encoder } from '@solana/kit';

import { useApi } from '@/features/api/use-api';
import { useWallet } from '@/features/wallet/wallet-provider';

export function useQuote() {
  const api = useApi();
  return useMutation({
    mutationFn: (request: SwapQuoteRequest) =>
      api.post<SwapQuoteResponse>('/v1/swap/quote', request),
  });
}

/** Has the wallet sign the quoted transaction, then hands it to the server to send. */
export function useSwap() {
  const api = useApi();
  const { signTransaction } = useWallet();
  return useMutation({
    mutationFn: async (quote: SwapQuoteResponse): Promise<SwapSubmitResponse> => {
      const signed = await signTransaction(
        new Uint8Array(getBase64Encoder().encode(quote.transaction)),
      );
      const request: SwapSubmitRequest = {
        signedTransaction: getBase64Decoder().decode(signed),
        requestId: quote.requestId,
      };
      try {
        return await api.post<SwapSubmitResponse>('/v1/swap/submit', request);
      } catch {
        // The wallet has signed, so the swap may still land: never call this a plain failure.
        return {
          status: 'unknown',
          message:
            'We could not confirm whether the swap went through. Check your wallet before trying again.',
        };
      }
    },
  });
}
