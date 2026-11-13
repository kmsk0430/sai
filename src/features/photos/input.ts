import { readCapturedAt, readPhotoCoordinates } from '@/features/photos/metadata';
import type { PhotoInput } from '@/features/photos/types';

let photoSequence = 0;

export function makePhotoInput(asset: {
  uri: string; fileName?: string | null; mimeType?: string; width?: number; height?: number;
  exif?: Record<string, unknown> | null;
}): PhotoInput {
  const extension = (asset.fileName ?? asset.uri).split(/[?#]/)[0].split('.').pop()?.toLowerCase();
  const mimeExtensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif', 'image/avif': 'avif' };
  const format = mimeExtensions[asset.mimeType ?? ''] ?? (extension && /^(jpe?g|png|webp|heic|heif|gif|avif)$/.test(extension) ? extension : 'jpg');
  const id = `${Date.now().toString(36)}-${(++photoSequence).toString(36)}-${Math.random().toString(36).slice(2)}`;
  return { id, relativePath: `${id}.${format}`, sourceUri: asset.uri, width: asset.width || undefined, height: asset.height || undefined,
    capturedAt: readCapturedAt(asset.exif), coordinates: readPhotoCoordinates(asset.exif) };
}
