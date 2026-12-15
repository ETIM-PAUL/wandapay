import AsyncStorage from '@react-native-async-storage/async-storage';

const PAYOUT = 'wandapay.shop.payout';
const NAME = 'wandapay.shop.name';

/** A payout wallet chosen in place of the connected one. Null means "use the connected wallet". */
export const readPayout = () => AsyncStorage.getItem(PAYOUT);
export const savePayout = (address: string | null) =>
  address ? AsyncStorage.setItem(PAYOUT, address) : AsyncStorage.removeItem(PAYOUT);

export const readShopName = () => AsyncStorage.getItem(NAME);
export const saveShopName = (name: string) => AsyncStorage.setItem(NAME, name.trim().slice(0, 50));
