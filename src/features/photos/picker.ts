import { launchImageLibraryAsync } from 'expo-image-picker';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { makePhotoInput } from '@/features/photos/input';

export async function pickPhotos(currentCount: number): Promise<PhotoInput[]> {
  const remaining = MAX_RECORD_PHOTOS - currentCount;
  if (remaining <= 0) throw new Error(`사진은 최대 ${MAX_RECORD_PHOTOS}장까지 남길 수 있어요.`);
  // 사진 목록을 직접 조회하지 않고 기본 선택창에서 사용자가 고른 사진만 처리한다.
  const result = await launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining,
    orderedSelection: true, quality: 1, exif: true,
  });
  if (result.canceled) return [];
  // 선택기가 제공한 정보만 사용한다. GPS를 더 읽으려고 사진함·미디어 위치 권한을 요청하지 않는다.
  return result.assets.slice(0, remaining).map(makePhotoInput);
}
