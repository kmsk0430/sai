import { Platform } from 'react-native';
import * as Location from 'expo-location';
import type { PhotoCoordinates } from '@/features/photos/metadata';

export function formatPhotoAddress(address: Location.LocationGeocodedAddress): string | undefined {
  const formatted = address.formattedAddress?.trim();
  if (formatted && formatted.length <= 200) return formatted;
  const parts = [address.isoCountryCode === 'KR' ? null : address.country, address.region, address.city, address.subregion, address.district, address.street, address.streetNumber];
  const seen = new Set<string>();
  const result = parts.flatMap((part) => {
    const text = part?.trim();
    if (!text) return [];
    const key = text.replace(/(?:특별자치도|특별자치시|특별시|광역시|도|시)$/, '').toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [text];
  }).join(' ');
  return result && result.length <= 200 ? result : undefined;
}

export type AddressResult = { status: 'found'; address: string } | { status: 'permission' | 'empty' | 'failed' | 'cancelled' };
const cached = new Map<string, string>();
let geocoding: Promise<unknown> = Promise.resolve();

export async function lookupPhotoAddress(coordinates: PhotoCoordinates, signal: AbortSignal): Promise<AddressResult> {
  if (signal.aborted) return { status: 'cancelled' };
  if (!Number.isFinite(coordinates.latitude) || Math.abs(coordinates.latitude) > 90
    || !Number.isFinite(coordinates.longitude) || Math.abs(coordinates.longitude) > 180) return { status: 'failed' };
  try {
    if (Platform.OS === 'web') return { status: 'failed' };
    // 갤러리에서 얻은 좌표를 주소로 바꾸려고 추가 권한창을 띄우지 않는다.
    if (Platform.OS === 'android' && !(await Location.getForegroundPermissionsAsync()).granted) return { status: 'permission' };
    if (signal.aborted) return { status: 'cancelled' };
    const key = `${coordinates.latitude},${coordinates.longitude}`;
    const previous = cached.get(key);
    if (previous) return { status: 'found', address: previous };
    const deadline = Date.now() + 10_000;
    const request = geocoding.then(async (): Promise<AddressResult> => {
      if (signal.aborted || Date.now() > deadline) return { status: 'cancelled' };
      const known = cached.get(key);
      if (known) return { status: 'found', address: known };
      const results = await Location.reverseGeocodeAsync(coordinates);
      if (signal.aborted) return { status: 'cancelled' };
      const address = results.map(formatPhotoAddress).find(Boolean);
      if (!address) return { status: 'empty' };
      if (cached.size >= 100) cached.clear();
      cached.set(key, address);
      return { status: 'found', address };
    });
    geocoding = request.catch(() => {});
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([request, new Promise<AddressResult>((resolve) => { timer = setTimeout(() => resolve({ status: 'failed' }), 10_000); })]);
    } finally { clearTimeout(timer); }
  } catch { return { status: signal.aborted ? 'cancelled' : 'failed' }; }
}
