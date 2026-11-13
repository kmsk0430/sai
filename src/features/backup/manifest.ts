import { isPhotoPath } from '@/features/photos/storage';
import { MAX_RECORD_PHOTOS } from '@/features/photos/types';
import { PLACE_ADDRESS_LIMIT, PLACE_NAME_LIMIT } from '@/features/places/place';
import { BACKUP_FORMAT_VERSION, type MomentRecord, type RecordPhoto, type RecordPlace } from '@/features/records/types';

export const BACKUP_LIMITS = {
  records: 10_000, photos: 20_000, manifestBytes: 16 * 1024 * 1024,
  photoBytes: 100 * 1024 * 1024, totalBytes: 2_000_000_000,
};

export interface BackupPhotoFile { path: string; size: number; md5: string }
export interface BackupManifest {
  format: 'sai-backup';
  version: number;
  exportedAt: string;
  recordSequence: number;
  records: MomentRecord[];
  files: BackupPhotoFile[];
}

function invalid(): never { throw new Error('백업 내용이 올바르지 않거나 손상됐어요.'); }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown): string { return typeof value === 'string' ? value : invalid(); }
function integer(value: unknown, minimum: number, maximum: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum ? value : invalid();
}
function date(value: unknown): string {
  const result = text(value);
  // 기기 시간대에 따라 날짜가 달라지는 모호한 로컬 시각은 받지 않는다.
  if (!/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(result) || !Number.isFinite(Date.parse(result))) return invalid();
  return result;
}
function optionalText(value: unknown, maximum: number): string | undefined {
  if (value === undefined) return undefined;
  const result = text(value);
  return result.length <= maximum ? result : invalid();
}
function coordinates(value: unknown): RecordPhoto['coordinates'] {
  if (value === undefined) return undefined;
  const point = object(value);
  if (typeof point.latitude !== 'number' || !Number.isFinite(point.latitude) || Math.abs(point.latitude) > 90
    || typeof point.longitude !== 'number' || !Number.isFinite(point.longitude) || Math.abs(point.longitude) > 180) return invalid();
  return { latitude: point.latitude, longitude: point.longitude };
}
function photo(value: unknown): RecordPhoto {
  const item = object(value);
  const id = text(item.id);
  const relativePath = text(item.relativePath);
  if (!id || id.length > 200 || !isPhotoPath(relativePath) || relativePath.length > 240) return invalid();
  return {
    id, relativePath,
    width: item.width === undefined ? undefined : integer(item.width, 1, 100_000),
    height: item.height === undefined ? undefined : integer(item.height, 1, 100_000),
    capturedAt: item.capturedAt === undefined ? undefined : date(item.capturedAt),
    coordinates: coordinates(item.coordinates),
  };
}
function place(value: unknown): RecordPlace | undefined {
  if (value === undefined) return undefined;
  const item = object(value);
  const name = optionalText(item.name, PLACE_NAME_LIMIT);
  const address = optionalText(item.address, PLACE_ADDRESS_LIMIT);
  if (!name?.trim() && !address?.trim()) return invalid();
  if (item.source !== 'manual' && item.source !== 'estimated' && item.source !== 'selected') return invalid();
  if (item.provider !== undefined && item.provider !== 'kakao') return invalid();
  return { name, address, source: item.source, coordinates: coordinates(item.coordinates),
    provider: item.provider, providerPlaceId: optionalText(item.providerPlaceId, 200) };
}

// 외부 파일과 DB 스냅샷에 같은 검증을 적용한다. 읽기 실패를 빈 기록으로 바꿔 백업하지 않는다.
export function validateManifest(value: unknown): BackupManifest {
  const input = object(value);
  if (input.format !== 'sai-backup') return invalid();
  if (input.version !== 1 && input.version !== BACKUP_FORMAT_VERSION) throw new Error('지원하지 않는 백업 버전이에요. 앱 버전을 확인해주세요.');
  if (!Array.isArray(input.records) || input.records.length > BACKUP_LIMITS.records
    || !Array.isArray(input.files) || input.files.length > BACKUP_LIMITS.photos) return invalid();
  const ids = new Set<string>();
  const referenced = new Set<string>();
  const records = input.records.map((value: unknown): MomentRecord => {
    const row = object(value);
    const id = text(row.id);
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || ids.has(id)) return invalid();
    ids.add(id);
    const memo = text(row.memo);
    if (!Array.isArray(row.photos) || row.photos.length > MAX_RECORD_PHOTOS) return invalid();
    const photos = row.photos.map(photo);
    if (!memo.trim() && !photos.length) return invalid();
    if (new Set(photos.map((item) => item.id)).size !== photos.length) return invalid();
    for (const item of photos) {
      if (referenced.has(item.relativePath)) return invalid();
      referenced.add(item.relativePath);
    }
    if (input.version === 2 && typeof row.isFavorite !== 'boolean') return invalid();
    return { id, memo, isFavorite: input.version === 1 ? false : row.isFavorite as boolean, photos, place: place(row.place), occurredAt: date(row.occurredAt), createdAt: date(row.createdAt), updatedAt: date(row.updatedAt) };
  });
  let total = 0;
  const paths = new Set<string>();
  const files = input.files.map((value: unknown): BackupPhotoFile => {
    const item = object(value);
    const path = text(item.path);
    const size = integer(item.size, 1, BACKUP_LIMITS.photoBytes);
    const md5 = text(item.md5);
    if (!referenced.has(path) || paths.has(path) || !/^[a-f0-9]{32}$/.test(md5)) return invalid();
    paths.add(path);
    total += size;
    if (total > BACKUP_LIMITS.totalBytes) return invalid();
    return { path, size, md5 };
  });
  if (paths.size !== referenced.size) return invalid();
  const recordSequence = integer(input.recordSequence, 0, Number.MAX_SAFE_INTEGER - 1);
  if (records.some((row) => Number(row.id) > recordSequence)) return invalid();
  return { format: 'sai-backup', version: BACKUP_FORMAT_VERSION, exportedAt: date(input.exportedAt), recordSequence, records, files };
}
