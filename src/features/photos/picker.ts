import { launchImageLibraryAsync, type ImagePickerOptions } from 'expo-image-picker';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { makePhotoInput } from '@/features/photos/input';
import { isGalleryLocationActive, supportsGalleryLocation } from '@/features/photos/galleryLocation';
import { withExternalFlow } from '@/features/lock/externalFlow';

export interface PickedPhotos {
  photos: PhotoInput[];
  /** 위치 없이 추가됐고 '갤러리 사진 위치 읽기'가 꺼져 있거나 권한이 부족할 때 true. */
  suggestLocationSetting: boolean;
}

export async function pickPhotos(currentCount: number): Promise<PickedPhotos> {
  const remaining = MAX_RECORD_PHOTOS - currentCount;
  if (remaining <= 0) throw new Error(`사진은 최대 ${MAX_RECORD_PHOTOS}장까지 남길 수 있어요.`);
  // 권한은 설정의 '갤러리 사진 위치 읽기'에서만 요청한다. 여기서는 권한창 없이 바로 선택창을 연다.
  const readOriginalLocation = await isGalleryLocationActive();
  // originalLocation은 patches/의 expo-image-picker 패치가 추가한 Android 전용 옵션이라 타입에 없다.
  const options: ImagePickerOptions & { originalLocation: boolean } = {
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining,
    orderedSelection: true, quality: 1, exif: true, originalLocation: readOriginalLocation,
  };
  // 사진 목록을 직접 조회하지 않고 기본 선택창에서 사용자가 고른 사진만 처리한다.
  const result = await withExternalFlow(() => launchImageLibraryAsync(options));
  if (result.canceled) return { photos: [], suggestLocationSetting: false };
  // 선택기가 준 좌표, 또는 설정을 켰을 때 원본에서 읽은 좌표만 사용한다.
  const photos = result.assets.slice(0, remaining).map(makePhotoInput);
  const suggestLocationSetting = supportsGalleryLocation && !readOriginalLocation && photos.some((photo) => !photo.coordinates);
  return { photos, suggestLocationSetting };
}
