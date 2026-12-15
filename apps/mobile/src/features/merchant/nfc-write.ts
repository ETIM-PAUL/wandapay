import NfcManager, { Ndef, NfcTech } from 'react-native-nfc-manager';

import { NfcUnavailable } from '@/features/pay/nfc';

/** Writes a payment link onto an NFC sticker held to the back of the phone. */
export async function writeSticker(link: string): Promise<boolean> {
  if (!(await NfcManager.isSupported())) throw new NfcUnavailable('This phone has no NFC.');
  await NfcManager.start();
  if (!(await NfcManager.isEnabled())) {
    throw new NfcUnavailable('Turn on NFC in Settings, then try again.');
  }
  try {
    await NfcManager.requestTechnology(NfcTech.Ndef);
    await NfcManager.ndefHandler.writeNdefMessage(Ndef.encodeMessage([Ndef.uriRecord(link)]));
    return true;
  } catch {
    // Backing out, or a sticker that is read-only or too small.
    return false;
  } finally {
    void NfcManager.cancelTechnologyRequest().catch(() => undefined);
  }
}
