import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { readPhotoCoordinates, type PhotoCoordinates } from '@/features/photos/metadata';
import type { RecordPhoto } from '@/features/records/types';
import { withExternalFlow } from '@/features/lock/externalFlow';

/**
 * 카메라의 위치 태그가 꺼져 있으면 갤러리 사진에 좌표가 없다. 방금 찍은 사진이라면 아직 그 자리에
 * 있을 가능성이 높으므로 지금 위치를 대신 남길 수 있게 한다. 오래된 사진은 다른 곳에서 찍었을 수 있어 제외한다.
 */
export const RECENT_PHOTO_MS = 10 * 60_000;
// 카메라와 기기 시계가 조금 어긋나 촬영 시각이 미래로 읽히는 경우를 허용한다.
const CLOCK_SKEW_MS = 60_000;
const LOCATION_TIMEOUT_MS = 10_000;

/** 함께 고른 사진 중 하나라도 좌표가 있으면 그 좌표가 장소 기준이 되므로 지금 위치를 쓰지 않는다. */
export function findRecentPhoto<T extends RecordPhoto>(photos: readonly T[], now = Date.now()): T | undefined {
  if (photos.some((photo) => photo.coordinates)) return undefined;
  return photos.find((photo) => {
    const capturedAt = Date.parse(photo.capturedAt ?? '');
    return Number.isFinite(capturedAt) && capturedAt >= now - RECENT_PHOTO_MS && capturedAt <= now + CLOCK_SKEW_MS;
  });
}

export type CurrentLocationResult = { status: 'found'; coordinates: PhotoCoordinates } | { status: 'permission' | 'failed' };

/** 권한창은 사용자가 직접 남기겠다고 고른 경우에만 띄운다. 자동 모드는 이미 허용된 권한만 사용한다. */
export async function readCurrentCoordinates(askPermission: boolean): Promise<CurrentLocationResult> {
  if (Platform.OS === 'web') return { status: 'failed' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && askPermission && permission.canAskAgain) permission = await withExternalFlow(() => Location.requestForegroundPermissionsAsync());
    if (!permission.granted) return { status: 'permission' };
    // 주소 수준이면 충분하므로 최근에 받은 위치가 있으면 그대로 쓰고, 없을 때만 새로 요청한다.
    // 네트워크 위치가 꺼진 기기는 보통 정확도로 요청하면 GPS를 켜지 않아 위치를 받지 못하므로 높은 정확도로 한 번만 요청한다.
    const position = await Location.getLastKnownPositionAsync({ maxAge: 120_000, requiredAccuracy: 200 })
      ?? await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }),
        new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), LOCATION_TIMEOUT_MS); }),
      ]);
    const coordinates = position && readPhotoCoordinates({ GPSLatitude: position.coords.latitude, GPSLongitude: position.coords.longitude });
    return coordinates ? { status: 'found', coordinates } : { status: 'failed' };
  } catch { return { status: 'failed' }; }
  finally { clearTimeout(timer); }
}
