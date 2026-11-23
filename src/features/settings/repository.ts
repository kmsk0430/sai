import { DEFAULT_TYPOGRAPHY, isTypographyId, type TypographyId } from '@/constants/typography';
import { getDatabase } from '@/lib/database';
import { isThemeMode, type ThemeMode } from '@/constants/theme';

const TYPOGRAPHY_KEY = 'typography-preset';
const CAPTURE_LOCATION_KEY = 'capture-location';
const GALLERY_LOCATION_KEY = 'gallery-photo-location';
const RECENT_PHOTO_LOCATION_KEY = 'recent-photo-location';
const CAMERA_GALLERY_SAVE_KEY = 'camera-gallery-save';
const THEME_MODE_KEY = 'appearance-mode';
const legacyTypography: Record<string, TypographyId> = {
  A: 'pretendard', B: 'gowun-batang', C: 'gowun-dodum',
};

export async function loadTypography(): Promise<TypographyId> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?', TYPOGRAPHY_KEY,
  );
  if (row) return isTypographyId(row.value) ? row.value : DEFAULT_TYPOGRAPHY;

  // 이전 A/B/C는 당시 폰트로 이관한다. 바뀐 표시 문자로 해석하지 않는다.
  const legacy = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?', 'typography',
  );
  const migrated = legacy && Object.hasOwn(legacyTypography, legacy.value) ? legacyTypography[legacy.value] : undefined;
  if (!migrated) return DEFAULT_TYPOGRAPHY;
  await saveTypography(migrated);
  return migrated;
}

export async function saveTypography(value: TypographyId) {
  if (!isTypographyId(value)) throw new Error('지원하지 않는 글꼴입니다.');
  const database = await getDatabase();
  await database.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    TYPOGRAPHY_KEY, value,
  );
}

/** null이면 아직 선택하지 않은 상태이며, 첫 실행 안내에서 선택한다. */
export async function loadCaptureLocation(): Promise<boolean | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', CAPTURE_LOCATION_KEY);
  return row ? row.value === 'on' : null;
}

export async function saveCaptureLocation(enabled: boolean) {
  const database = await getDatabase();
  await database.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    CAPTURE_LOCATION_KEY, enabled ? 'on' : 'off');
}

/** 갤러리 사진의 원본 위치를 읽을지에 대한 사용자의 선택. 기본은 꺼짐이며 실제 권한 상태와는 별개다. */
export async function loadGalleryLocation(): Promise<boolean> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', GALLERY_LOCATION_KEY);
  return row?.value === 'on';
}

export async function saveGalleryLocation(enabled: boolean) {
  const database = await getDatabase();
  await database.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    GALLERY_LOCATION_KEY, enabled ? 'on' : 'off');
}

/** 사이에서 찍은 사진을 휴대폰 갤러리에도 저장할지. 기본은 켜짐이다. */
export async function loadCameraGallerySave(): Promise<boolean> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', CAMERA_GALLERY_SAVE_KEY);
  return row?.value !== 'off';
}

export async function saveCameraGallerySave(enabled: boolean) {
  const database = await getDatabase();
  await database.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    CAMERA_GALLERY_SAVE_KEY, enabled ? 'on' : 'off');
}

export const recentPhotoLocationModes = ['ask', 'auto', 'off'] as const;
export type RecentPhotoLocationMode = typeof recentPhotoLocationModes[number];
export const DEFAULT_RECENT_PHOTO_LOCATION: RecentPhotoLocationMode = 'ask';

export function isRecentPhotoLocationMode(value: unknown): value is RecentPhotoLocationMode {
  return recentPhotoLocationModes.includes(value as RecentPhotoLocationMode);
}

/** 방금 찍은 위치 없는 갤러리 사진에 지금 위치를 남길지. 기본은 매번 묻기다. */
export async function loadRecentPhotoLocation(): Promise<RecentPhotoLocationMode> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', RECENT_PHOTO_LOCATION_KEY);
  return isRecentPhotoLocationMode(row?.value) ? row.value : DEFAULT_RECENT_PHOTO_LOCATION;
}

export async function saveRecentPhotoLocation(value: RecentPhotoLocationMode) {
  if (!isRecentPhotoLocationMode(value)) throw new Error('지원하지 않는 설정이에요.');
  const database = await getDatabase();
  await database.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    RECENT_PHOTO_LOCATION_KEY, value);
}

export async function loadThemeMode(): Promise<ThemeMode> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', THEME_MODE_KEY);
  return isThemeMode(row?.value) ? row.value : 'system';
}

export async function saveThemeMode(value: ThemeMode) {
  if (!isThemeMode(value)) throw new Error('지원하지 않는 화면 모드예요.');
  const database = await getDatabase();
  await database.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', THEME_MODE_KEY, value);
}
