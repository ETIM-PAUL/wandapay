import NfcManager, { Ndef, NfcTech } from 'react-native-nfc-manager';

/** Why a sticker could not be read, in words for the user. */
export class NfcUnavailable extends Error {}

/**
 * Waits for the phone to touch an NFC sticker and returns the link written on it: a Solana Pay
 * request or a token link. Resolves null when the user backs out.
 */
export async function readSticker(): Promise<string | null> {
  if (!(await NfcManager.isSupported())) throw new NfcUnavailable('This phone has no NFC.');
  await NfcManager.start();
  if (!(await NfcManager.isEnabled())) {
    throw new NfcUnavailable('Turn on NFC in Settings, then try again.');
  }
  try {
    await NfcManager.requestTechnology(NfcTech.Ndef);
    const tag = await NfcManager.getTag();
    for (const record of tag?.ndefMessage ?? []) {
      const payload = Uint8Array.from(record.payload);
      // A link is a "U" record; some writers store it as plain "T" text.
      const value = Ndef.isType(record, Ndef.TNF_WELL_KNOWN, Ndef.RTD_URI)
        ? Ndef.uri.decodePayload(payload)
        : Ndef.isType(record, Ndef.TNF_WELL_KNOWN, Ndef.RTD_TEXT)
          ? Ndef.text.decodePayload(payload)
          : null;
      if (value) return value;
    }
    throw new NfcUnavailable('That sticker has no payment on it.');
  } catch (error) {
    if (error instanceof NfcUnavailable) throw error;
    // Backing out of the system prompt is not a failure.
    return null;
  } finally {
    void NfcManager.cancelTechnologyRequest().catch(() => undefined);
  }
}
