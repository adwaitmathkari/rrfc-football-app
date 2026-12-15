import type { DirectoryEntry } from '../api/types';

/**
 * UPI deep link (NPCI format). Opens GPay / PhonePe / Paytm with the payee filled in;
 * the same string encoded as a QR can be scanned by any UPI app. No amount, so the payer enters it.
 */
export function upiLink(entry: Pick<DirectoryEntry, 'upiId' | 'upiName' | 'name'>): string | null {
  if (!entry.upiId) return null;
  const params = new URLSearchParams({ pa: entry.upiId, pn: entry.upiName ?? entry.name, cu: 'INR' });
  return `upi://pay?${params.toString()}`;
}

/** Google Maps directions link: the stored link if there is one, otherwise a search for name + area. */
export function mapsLink(entry: Pick<DirectoryEntry, 'mapsUrl' | 'name' | 'area'>): string {
  if (entry.mapsUrl) return entry.mapsUrl;
  const query = [entry.name, entry.area].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
