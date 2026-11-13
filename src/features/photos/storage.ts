import { Directory, File, Paths } from 'expo-file-system';
import type { RecordPhoto } from '@/features/records/types';
import type { PhotoInput } from '@/features/photos/types';

const photoDirectory = () => new Directory(Paths.document, 'photos');
export const isPhotoPath = (value: string) => /^[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|heic|heif|gif|avif)$/i.test(value);

export function getPhotoUri(photo: RecordPhoto): string {
  if (!isPhotoPath(photo.relativePath)) return '';
  return new File(photoDirectory(), photo.relativePath).uri;
}

export function removeTemporaryPhoto(uri: string) {
  if (!uri.startsWith(Paths.cache.uri)) return;
  try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* OS의 캐시 정리에 맡긴다. */ }
}

export function removePhotoFiles(photos: readonly RecordPhoto[]) {
  for (const photo of photos) {
    if (!isPhotoPath(photo.relativePath)) continue;
    try {
      const file = new File(getPhotoUri(photo));
      if (file.exists) file.delete();
    } catch {
      // 정리 실패가 저장 결과를 바꾸지 않게 한다. 남은 파일은 다음 실행에서 재정리한다.
    }
  }
}

export async function preparePhotos(inputs: readonly PhotoInput[], existing: readonly RecordPhoto[]) {
  const created: RecordPhoto[] = [];
  const photos: RecordPhoto[] = [];
  const known = new Map(existing.map((photo) => [photo.id, photo]));
  try {
    if (inputs.some((photo) => photo.sourceUri)) photoDirectory().create({ intermediates: true, idempotent: true });
    for (const input of inputs) {
      if (!isPhotoPath(input.relativePath)) throw new Error('사진 경로를 확인할 수 없어요.');
      const photo: RecordPhoto = {
        id: input.id, relativePath: input.relativePath,
        width: input.width, height: input.height, capturedAt: input.capturedAt, coordinates: input.coordinates,
      };
      if (input.sourceUri) {
        const destination = new File(getPhotoUri(photo));
        if (destination.exists) throw new Error('사진 파일 이름이 겹쳤어요. 사진을 다시 선택해주세요.');
        created.push(photo);
        await new File(input.sourceUri).copy(destination);
        if (!destination.exists || destination.size === 0) throw new Error('사진을 보관하지 못했어요.');
      } else if (known.get(input.id)?.relativePath !== input.relativePath) {
        throw new Error('기존 사진 연결을 확인할 수 없어요.');
      }
      photos.push(photo);
    }
    return { photos, created };
  } catch (error) {
    removePhotoFiles(created);
    throw error;
  }
}

export function cleanupPhotoFiles(referenced: ReadonlySet<string>) {
  const directory = photoDirectory();
  if (!directory.exists) return;
  for (const entry of directory.list()) {
    if (entry instanceof File && isPhotoPath(entry.name) && !referenced.has(entry.name)) {
      try { entry.delete(); } catch { /* 다음 실행에서 다시 정리한다. */ }
    }
  }
}
