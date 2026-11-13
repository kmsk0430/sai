import type { RecordPlace } from '@/features/records/types';

export const PLACE_NAME_LIMIT = 80;
export const PLACE_ADDRESS_LIMIT = 200;

export function normalizePlace(place: RecordPlace | null | undefined): RecordPlace | undefined {
  if (!place) return undefined;
  const name = place.name?.trim() || undefined;
  const address = place.address?.trim() || undefined;
  if (!name && !address) return undefined;
  if ((name?.length ?? 0) > PLACE_NAME_LIMIT || (address?.length ?? 0) > PLACE_ADDRESS_LIMIT) throw new Error('장소 입력 길이를 확인해주세요.');
  if (!['manual', 'selected', 'estimated'].includes(place.source)) throw new Error('장소 출처를 확인해주세요.');
  if (place.coordinates && (!Number.isFinite(place.coordinates.latitude) || Math.abs(place.coordinates.latitude) > 90
    || !Number.isFinite(place.coordinates.longitude) || Math.abs(place.coordinates.longitude) > 180)) throw new Error('장소 좌표를 확인해주세요.');
  return {
    name, address, source: place.source,
    ...(place.coordinates ? { coordinates: place.coordinates } : {}),
    ...(place.provider ? { provider: place.provider } : {}),
    ...(place.providerPlaceId ? { providerPlaceId: place.providerPlaceId } : {}),
  };
}

export function placeLabel(place: RecordPlace | undefined) {
  return [place?.name, place?.address].filter(Boolean).join(' · ');
}
