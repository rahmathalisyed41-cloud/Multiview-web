import { DB_CONSTRAINTS } from '../types/database';

export interface UpiPaymentLinks {
  standardUri: string;
  gpayUri: string;
  phonepeUri: string;
  paytmUri: string;
}

export function generateOrderRef(): string {
  const nowPart = Date.now().toString(36).toUpperCase().slice(-5);
  const randBytes = new Uint8Array(3);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(randBytes);
  } else {
    randBytes[0] = Math.floor(Math.random() * 255);
    randBytes[1] = Math.floor(Math.random() * 255);
    randBytes[2] = Math.floor(Math.random() * 255);
  }
  const randPart = Array.from(randBytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join('');
  return `MV-${nowPart}-${randPart}`;
}

export function isValidConfiguredUpiId(upiId: string): boolean {
  return DB_CONSTRAINTS.REQUIRED_UPI_ID_REGEX.test(upiId.trim());
}

export function buildUpiPaymentLinks(params: {
  upiId: string;
  payeeName: string;
  amountInr: number;
  note: string;
  orderRef: string;
}): UpiPaymentLinks | null {
  const cleanUpi = params.upiId.trim();
  if (!isValidConfiguredUpiId(cleanUpi)) {
    return null;
  }

  const cleanName = params.payeeName.trim().slice(0, 60) || 'MultiView';
  const amount = Math.max(1, Math.round(params.amountInr)).toFixed(2);
  const cleanNote = params.note.trim().slice(0, 80);
  const cleanRef = params.orderRef.trim().slice(0, 35);

  const query = new URLSearchParams({
    pa: cleanUpi,
    pn: cleanName,
    am: amount,
    cu: 'INR',
    tr: cleanRef,
    tn: cleanNote,
  }).toString();

  return {
    standardUri: `upi://pay?${query}`,
    gpayUri: `tez://upi/pay?${query}`,
    phonepeUri: `phonepe://pay?${query}`,
    paytmUri: `paytmmp://pay?${query}`,
  };
}
