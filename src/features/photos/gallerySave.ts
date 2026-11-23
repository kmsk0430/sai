import { Platform } from 'react-native';
import { Album } from 'expo-media-library';

/**
 * 사이에서 찍은 사진을 휴대폰 갤러리에도 남긴다. Android 11부터는 앱이 새 사진을 추가하는 데 권한이 필요 없다.
 * 그보다 낮은 버전은 저장 권한을 따로 받아야 하고 iOS는 확인하지 못해 제공하지 않는다.
 */
export const supportsGallerySave = Platform.OS === 'android' && Number(Platform.Version) >= 30;
const ALBUM_NAME = '사이';

/** 파일을 그대로 복사하므로 촬영할 때 넣은 위치 정보도 함께 남는다. 실패해도 기록에는 영향을 주지 않는다. */
export async function saveCapturedPhoto(uri: string): Promise<boolean> {
  if (!supportsGallerySave) return false;
  try {
    await Album.create(ALBUM_NAME, [uri]);
    return true;
  } catch { return false; }
}
