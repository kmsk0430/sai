import { normalizePlace } from '@/features/places/place';
import { getDatabase } from '@/lib/database';
import type { MomentRecord, RecordPhoto, RecordPlace } from '@/features/records/types';
import type { PlaceRow } from '@/features/records/browse';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { cleanupPhotoFiles, isPhotoPath, preparePhotos, removePhotoFiles } from '@/features/photos/storage';

interface RecordRow {
  id: number;
  memo: string;
  is_favorite: number;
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

export class FutureRecordDateError extends Error {
  constructor() {
    super('지금보다 늦은 날짜와 시간은 선택할 수 없어요.');
    this.name = 'FutureRecordDateError';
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
  return { id: String(row.id), memo: row.memo, isFavorite: row.is_favorite === 1, photos, place, occurredAt: row.occurred_at, createdAt: row.created_at, updatedAt: row.updated_at };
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
  const selectedAt = input.occurredAt ?? existing?.occurredAt ?? new Date().toISOString();
  const selectedDate = new Date(selectedAt);
  if (!Number.isFinite(selectedDate.getTime())) throw new Error('기록 시각을 확인해주세요.');
  // 이전 버전에서 남긴 기록은 기존 날짜를 유지하는 수정도 허용한다.
  if (selectedDate.getTime() > Date.now() && selectedDate.getTime() !== Date.parse(existing?.occurredAt ?? '')) {
    throw new FutureRecordDateError();
  }
  const occurredAt = selectedDate.toISOString();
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


export interface RecordSearch {
  text: string;
  favoritesOnly: boolean;
  limit: number;
}

export async function searchRecords({ text, favoritesOnly, limit }: RecordSearch): Promise<MomentRecord[]> {
  const database = await getDatabase();
  const conditions: string[] = [];
  const parameters: (string | number)[] = [];
  if (favoritesOnly) conditions.push('is_favorite = 1');
  // LIKE의 와일드카드도 사용자 입력 그대로 찾고, 검색어는 SQL과 분리한다.
  for (const word of text.trim().slice(0, 120).split(/\s+/).filter(Boolean)) {
    const pattern = `%${word.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
    conditions.push(`(memo LIKE ? ESCAPE '\\' OR json_extract(place_json, '$.name') LIKE ? ESCAPE '\\' OR json_extract(place_json, '$.address') LIKE ? ESCAPE '\\')`);
    parameters.push(pattern, pattern, pattern);
  }
  const rows = await database.getAllAsync<RecordRow>(
    `SELECT * FROM records ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''} ORDER BY occurred_at DESC, id DESC LIMIT ?`,
    ...parameters, Math.max(1, Math.min(10_000, Math.trunc(limit) || 50)),
  );
  return rows.map(toRecord);
}

const favoriteCondition = (favoritesOnly: boolean) => favoritesOnly ? 'AND is_favorite = 1' : '';

/** 달 고르기와 달력에 쓸 기록 시각 전체. 현지 시각 기준으로 나누는 일은 화면 쪽에서 한다. */
export async function listRecordDates(favoritesOnly: boolean): Promise<string[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ occurred_at: string }>(`SELECT occurred_at FROM records WHERE 1 = 1 ${favoriteCondition(favoritesOnly)} ORDER BY occurred_at DESC`);
  return rows.map((row) => row.occurred_at);
}

/** from 이상 to 미만의 기록을 최신순으로 돌려준다. 한 달 단위로 쓰므로 나눠 받지 않는다. */
export async function listRecordsBetween(from: string, to: string, favoritesOnly: boolean): Promise<MomentRecord[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<RecordRow>(
    `SELECT * FROM records WHERE occurred_at >= ? AND occurred_at < ? ${favoriteCondition(favoritesOnly)} ORDER BY occurred_at DESC, id DESC`, from, to);
  return rows.map(toRecord);
}

export async function listPhotoRecords(favoritesOnly: boolean, limit: number): Promise<MomentRecord[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<RecordRow>(
    `SELECT * FROM records WHERE photos_json != '[]' ${favoriteCondition(favoritesOnly)} ORDER BY occurred_at DESC, id DESC LIMIT ?`,
    Math.max(1, Math.min(10_000, Math.trunc(limit) || 50)));
  return rows.map(toRecord).filter((record) => record.photos.length > 0);
}

/** 장소별로 묶는 데 필요한 값만 읽는다. total은 장소가 없는 기록 수를 알려주기 위한 전체 기록 수다. */
export async function listPlaceRows(favoritesOnly: boolean): Promise<{ rows: PlaceRow[]; total: number }> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<Pick<RecordRow, 'id' | 'occurred_at' | 'photos_json' | 'place_json'>>(
    `SELECT id, occurred_at, photos_json, place_json FROM records WHERE place_json IS NOT NULL ${favoriteCondition(favoritesOnly)} ORDER BY occurred_at DESC, id DESC`);
  const count = await database.getFirstAsync<{ total: number }>(`SELECT COUNT(*) AS total FROM records WHERE 1 = 1 ${favoriteCondition(favoritesOnly)}`);
  return {
    total: count?.total ?? 0,
    rows: rows.map((row) => {
      const record = toRecord({ ...row, memo: '', is_favorite: 0, created_at: row.occurred_at, updated_at: row.occurred_at });
      return { id: record.id, occurredAt: record.occurredAt, place: record.place, photo: record.photos[0] };
    }),
  };
}

/** 넘겨준 순서와 상관없이 최신순으로 돌려준다. SQLite의 바인딩 수 제한을 넘지 않게 한 번에 500개까지만 받는다. */
export async function listRecordsByIds(ids: readonly string[]): Promise<MomentRecord[]> {
  const valid = ids.filter((id) => /^[1-9]\d*$/.test(id)).slice(0, 500);
  if (!valid.length) return [];
  const database = await getDatabase();
  const rows = await database.getAllAsync<RecordRow>(
    `SELECT * FROM records WHERE id IN (${valid.map(() => '?').join(', ')}) ORDER BY occurred_at DESC, id DESC`, ...valid);
  return rows.map(toRecord);
}

export function setRecordFavorite(id: string, favorite: boolean): Promise<void> {
  return withRecordStorageLock(async () => {
    if (!/^[1-9]\d*$/.test(id)) throw new RecordNotFoundError();
    const database = await getDatabase();
    const result = await database.runAsync('UPDATE records SET is_favorite = ?, updated_at = ? WHERE id = ?', favorite ? 1 : 0, new Date().toISOString(), id);
    if (!result.changes) throw new RecordNotFoundError();
  });
}
