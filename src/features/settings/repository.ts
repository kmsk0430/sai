import { DEFAULT_TYPOGRAPHY, isTypographyId, type TypographyId } from '@/constants/typography';
import { getDatabase } from '@/lib/database';

const TYPOGRAPHY_KEY = 'typography-preset';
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
