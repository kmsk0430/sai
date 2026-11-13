import { launchImageLibraryAsync } from 'expo-image-picker';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { PHOTO_METADATA_ENABLED, readCapturedAt, readPhotoCoordinates } from '@/features/photos/metadata';

let photoSequence = 0;

export async function pickPhotos(currentCount: number): Promise<PhotoInput[]> {
  const remaining = MAX_RECORD_PHOTOS - currentCount;
  if (remaining <= 0) throw new Error(`사진은 최대 ${MAX_RECORD_PHOTOS}장까지 남길 수 있어요.`);
  // 사진 목록을 직접 조회하지 않고 기본 선택창에서 사용자가 고른 사진만 처리한다.
  const result = await launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining,
    orderedSelection: true, quality: 1, exif: PHOTO_METADATA_ENABLED,
  });
  if (result.canceled) return [];
  return result.assets.slice(0, remaining).map((asset) => {
    // 권한 없이 쓰는 기본 선택창은 GPS를 제거하고 넘겨주므로, 스위치를 켜도 좌표는 대부분 비어 있다.
    const coordinates = PHOTO_METADATA_ENABLED ? readPhotoCoordinates(asset.exif) : undefined;
    const extension = (asset.fileName ?? asset.uri).split(/[?#]/)[0].split('.').pop()?.toLowerCase();
    const mimeExtensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif', 'image/avif': 'avif' };
    const format = mimeExtensions[asset.mimeType ?? ''] ?? (extension && /^(jpe?g|png|webp|heic|heif|gif|avif)$/.test(extension) ? extension : 'jpg');
    const id = `${Date.now().toString(36)}-${(++photoSequence).toString(36)}-${Math.random().toString(36).slice(2)}`;
    return { id, relativePath: `${id}.${format}`, sourceUri: asset.uri,
      width: asset.width || undefined, height: asset.height || undefined, capturedAt: PHOTO_METADATA_ENABLED ? readCapturedAt(asset.exif) : undefined, coordinates };
  });
}
