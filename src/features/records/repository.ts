import { normalizePlace } from '@/features/places/place';
import { getDatabase } from '@/lib/database';
import type { MomentRecord, RecordPhoto, RecordPlace } from '@/features/records/types';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { cleanupPhotoFiles, isPhotoPath, preparePhotos, removePhotoFiles } from '@/features/photos/storage';

interface RecordRow {
  id: number;
  memo: string;
  occurred_at: string;
  created_at: string;
  updated_at: string;
  photos_json: string;
  place_json: string | null;
}

export interface RecordInput {
  memo: string;
  photos: PhotoInput[];
  occurredAt?: string;
  /** undefined는 기존 장소 유지, null은 장소 제거. */
  place?: RecordPlace | null;
}

export class RecordNotFoundError extends Error {
  constructor() {
    super('기록을 찾을 수 없어요.');
    this.name = 'RecordNotFoundError';
  }
}

function readPhotos(json: string): RecordPhoto[] {
  const value: unknown = JSON.parse(json);
  if (!Array.isArray(value) || value.some((photo: unknown) => !photo || typeof photo !== 'object'
    || !('id' in photo) || typeof photo.id !== 'string' || !('relativePath' in photo)
    || typeof photo.relativePath !== 'string' || !isPhotoPath(photo.relativePath))) {
    throw new Error('사진 연결 정보를 읽지 못했어요.');
  }
  return value as RecordPhoto[];
}

// 한 기록의 사진·장소 정보가 깨져도 목록 전체가 막히거나 그 기록을 지울 수 없게 되지 않도록,
// 읽지 못한 부분만 비운 채 돌려준다. 수정 저장은 saveRecord에서 따로 막는다.
function toRecord(row: RecordRow): MomentRecord {
  let photos: RecordPhoto[] = [];
  let place: RecordPlace | undefined;
  try { photos = readPhotos(row.photos_json); } catch { /* 사진 없이 보여준다. */ }
  try { place = normalizePlace(row.place_json ? JSON.parse(row.place_json) : undefined); } catch { /* 장소 없이 보여준다. */ }
  return { id: String(row.id), memo: row.memo, photos, place, occurredAt: row.occurred_at, createdAt: row.created_at, updatedAt: row.updated_at };
}

async function findRow(id: string): Promise<RecordRow | null> {
  if (!/^[1-9]\d*$/.test(id)) return null;
  const database = await getDatabase();
  return database.getFirstAsync<RecordRow>('SELECT * FROM records WHERE id = ?', id);
}

// 복사·DB 반영·파일 정리를 직렬화해 정리 중인 파일을 다른 저장이 참조하지 않게 한다.
let mutationQueue: Promise<unknown> = Promise.resolve();
export function withRecordStorageLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationQueue.then(operation);
  mutationQueue = result.catch(() => {});
  return result;
}
let startupCleanupStarted = false;

async function cleanupUnusedPhotos() {
  try {
    const database = await getDatabase();
    const rows = await database.getAllAsync<{ photos_json: string }>('SELECT photos_json FROM records');
    const referenced = new Set(rows.flatMap((row) => readPhotos(row.photos_json).map((photo) => photo.relativePath)));
    cleanupPhotoFiles(referenced);
  } catch {
    // DB나 연결 정보를 읽지 못하면 사진을 지우지 않는다.
  }
}

export async function listRecords(limit: number): Promise<MomentRecord[]> {
  if (!startupCleanupStarted) {
    startupCleanupStarted = true;
    await withRecordStorageLock(cleanupUnusedPhotos);
  }
  const database = await getDatabase();
  const rows = await database.getAllAsync<RecordRow>('SELECT * FROM records ORDER BY occurred_at DESC, id DESC LIMIT ?', limit);
  return rows.map(toRecord);
}

export async function getRecord(id: string): Promise<MomentRecord | null> {
  const row = await findRow(id);
  return row ? toRecord(row) : null;
}

async function saveRecord(id: string | undefined, input: RecordInput): Promise<string> {
  if (id !== undefined && !/^[1-9]\d*$/.test(id)) throw new RecordNotFoundError();
  const memo = input.memo.trim();
  if (!memo && !input.photos.length) throw new Error('사진이나 한마디를 남겨주세요.');
  if (input.photos.length > MAX_RECORD_PHOTOS) throw new Error(`사진은 최대 ${MAX_RECORD_PHOTOS}장까지 남길 수 있어요.`);
  if (new Set(input.photos.map((photo) => photo.id)).size !== input.photos.length
    || new Set(input.photos.map((photo) => photo.relativePath)).size !== input.photos.length) throw new Error('같은 사진 연결이 중복됐어요.');
  const row = id ? await findRow(id) : null;
  if (id && !row) throw new RecordNotFoundError();
  // 사진 연결이 깨진 기록을 덮어쓰면 남아 있는 사진 파일까지 정리 대상이 되므로 저장하지 않는다.
  if (row) readPhotos(row.photos_json);
  const existing = row ? toRecord(row) : null;
  const place = normalizePlace(input.place === undefined ? existing?.place : input.place);
  const placeJson = place ? JSON.stringify(place) : null;
  const selectedAt = input.occurredAt ?? existing?.occurredAt ?? input.photos.find((photo) => photo.capturedAt)?.capturedAt ?? new Date().toISOString();
  if (!Number.isFinite(new Date(selectedAt).getTime())) throw new Error('기록 시각을 확인해주세요.');
  const occurredAt = new Date(selectedAt).toISOString();
  const database = await getDatabase();
  const prepared = await preparePhotos(input.photos, existing?.photos ?? []);
  let resultId: string;
  try {
    const now = new Date().toISOString();
    if (id) {
      const result = await database.runAsync('UPDATE records SET memo = ?, photos_json = ?, occurred_at = ?, place_json = ?, updated_at = ? WHERE id = ?',
        memo, JSON.stringify(prepared.photos), occurredAt, placeJson, now, id);
      if (result.changes === 0) throw new RecordNotFoundError();
      resultId = id;
    } else {
      const result = await database.runAsync('INSERT INTO records (memo, photos_json, occurred_at, place_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        memo, JSON.stringify(prepared.photos), occurredAt, placeJson, now, now);
      resultId = String(result.lastInsertRowId);
    }
  } catch (error) {
    removePhotoFiles(prepared.created);
    throw error;
  }
  const kept = new Set(prepared.photos.map((photo) => photo.relativePath));
  removePhotoFiles((existing?.photos ?? []).filter((photo) => !kept.has(photo.relativePath)));
  return resultId;
}

export function createRecord(input: RecordInput): Promise<string> {
  return withRecordStorageLock(() => saveRecord(undefined, input));
}

export function updateRecord(id: string, input: RecordInput): Promise<string> {
  return withRecordStorageLock(() => saveRecord(id, input));
}

export function deleteRecord(id: string): Promise<void> {
  return withRecordStorageLock(async () => {
    if (!/^[1-9]\d*$/.test(id)) throw new RecordNotFoundError();
    const record = await getRecord(id);
    const database = await getDatabase();
    await database.runAsync('DELETE FROM records WHERE id = ?', id);
    removePhotoFiles(record?.photos ?? []);
  });
}
