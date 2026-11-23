import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { loadGalleryLocation, saveGalleryLocation } from '@/features/settings/repository';
import { withExternalFlow } from '@/features/lock/externalFlow';

/**
 * Android 10 이상의 사진 선택창은 고른 사진의 GPS를 지우고 넘겨준다. 사진 전체 접근과 미디어 위치
 * 권한이 모두 있으면 expo-image-picker 패치가 고른 사진의 원본에서 좌표만 읽는다(patches/ 참고).
 * '일부 사진만 허용'은 나중에 고를 사진을 포함하지 않으므로 원본을 읽을 수 없다.
 */
export const supportsGalleryLocation = Platform.OS === 'android' && Number(Platform.Version) >= 29;
export type GalleryAccess = 'all' | 'limited' | 'none';

const { PERMISSIONS } = PermissionsAndroid;
const readPermission = () => Number(Platform.Version) >= 33 ? PERMISSIONS.READ_MEDIA_IMAGES : PERMISSIONS.READ_EXTERNAL_STORAGE;

export async function getGalleryAccess(): Promise<GalleryAccess> {
  if (!supportsGalleryLocation) return 'none';
  if (await PermissionsAndroid.check(PERMISSIONS.ACCESS_MEDIA_LOCATION) && await PermissionsAndroid.check(readPermission())) return 'all';
  if (Number(Platform.Version) >= 34 && await PermissionsAndroid.check(PERMISSIONS.READ_MEDIA_VISUAL_USER_SELECTED)) return 'limited';
  return 'none';
}

export async function loadGalleryLocationState() {
  const [enabled, access] = await Promise.all([loadGalleryLocation(), getGalleryAccess()]);
  return { enabled, access };
}

/** 사용자가 켰고 권한도 모두 허용된 경우에만 원본 위치를 읽는다. */
export async function isGalleryLocationActive(): Promise<boolean> {
  if (!supportsGalleryLocation) return false;
  try {
    const { enabled, access } = await loadGalleryLocationState();
    return enabled && access === 'all';
  } catch { return false; }
}

/** 권한과 별개로 선택을 저장해, 휴대폰 설정에서 모두 허용으로 바꾸고 돌아오면 바로 켜진 상태가 된다. */
export async function setGalleryLocationEnabled(enabled: boolean): Promise<GalleryAccess> {
  await saveGalleryLocation(enabled);
  return getGalleryAccess();
}

/**
 * 시스템 권한창을 띄운다. 두 번 거절한 뒤에는 Android가 창 없이 바로 거절을 돌려주므로,
 * 그때는 blocked로 알려 휴대폰 설정으로 안내하게 한다.
 */
export async function requestGalleryAccess(): Promise<{ access: GalleryAccess; blocked: boolean }> {
  const result = await withExternalFlow(() => PermissionsAndroid.requestMultiple([readPermission(), PERMISSIONS.ACCESS_MEDIA_LOCATION]));
  const access = await getGalleryAccess();
  return { access, blocked: access === 'none' && Object.values(result).includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) };
}

export function openPhoneSettings() {
  return Linking.openSettings();
}
