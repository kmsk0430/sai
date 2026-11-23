import * as Location from 'expo-location';
import { readPhotoCoordinates, type PhotoCoordinates } from '@/features/photos/metadata';
import { saveCaptureLocation } from '@/features/settings/repository';
import { withExternalFlow } from '@/features/lock/externalFlow';

/** 권한 요청은 첫 안내·설정에서 켜거나, 켜 둔 상태로 촬영에 진입할 때만 한다. */
export async function requestCaptureLocationPermission(): Promise<boolean> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await withExternalFlow(() => Location.requestForegroundPermissionsAsync());
  return permission.granted;
}

export async function configureCaptureLocation(enabled: boolean): Promise<boolean> {
  const granted = enabled ? await requestCaptureLocationPermission() : false;
  await saveCaptureLocation(granted);
  return granted;
}

export function createCaptureLocationSession() {
  let stopped = false;
  let subscription: Location.LocationSubscription | undefined;
  let latest: Location.LocationObject | undefined;
  let waiting: (() => void) | undefined;

  // 촬영 미리보기가 떠 있는 동안만 갱신한다. 요청이 늦게 시작돼도 닫힌 세션은 즉시 해제한다.
  void Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog: false }, (value) => {
    if (stopped) return;
    latest = value;
    waiting?.();
  }, () => { waiting?.(); }).then((value) => {
    if (stopped) value.remove();
    else subscription = value;
  }).catch(() => { waiting?.(); });

  function coordinatesAt(shutterAt: number): PhotoCoordinates | undefined {
    // 예전 위치나 촬영 후 한참 이동한 위치를 사진에 붙이지 않는다. 대략적 위치 허용은 존중한다.
    if (stopped || !latest || !Number.isFinite(latest.timestamp) || latest.timestamp < shutterAt - 15_000 || latest.timestamp > shutterAt + 3000) return undefined;
    return readPhotoCoordinates({ GPSLatitude: latest.coords.latitude, GPSLongitude: latest.coords.longitude });
  }

  return {
    /** 기다리지 않고 지금 알고 있는 위치만 돌려준다. 촬영 전에 사진 파일에 넣을 좌표를 정할 때 쓴다. */
    latest: coordinatesAt,
    async read(shutterAt: number): Promise<PhotoCoordinates | undefined> {
      const known = coordinatesAt(shutterAt);
      if (known || stopped) return known;
      return new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          waiting = undefined;
          resolve(coordinatesAt(shutterAt));
        };
        const timer = setTimeout(finish, 3000);
        waiting = () => { if (stopped || coordinatesAt(shutterAt)) finish(); };
      });
    },
    stop() {
      if (stopped) return;
      stopped = true; latest = undefined; subscription?.remove(); subscription = undefined; waiting?.();
    },
  };
}
