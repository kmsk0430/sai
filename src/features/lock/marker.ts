import { getDatabase } from '@/lib/database';

/**
 * 앱을 지울 때 "앱 데이터 유지"를 고르면 기록은 남지만 Keystore의 키는 지워져 SecureStore의 비밀번호가
 * 사라진다. 그대로 두면 지웠다 다시 설치하는 것만으로 잠금이 풀리므로, 잠금을 켰다는 사실을 기록과
 * 같은 저장소에 따로 남겨 두고 비밀번호만 사라진 경우를 알아챈다.
 */
const MARKER_KEY = 'app-lock-enabled';

export async function loadLockMarker(): Promise<boolean> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', MARKER_KEY);
  return row?.value === '1';
}

export async function saveLockMarker(enabled: boolean) {
  const database = await getDatabase();
  if (enabled) await database.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', MARKER_KEY, '1');
  else await database.runAsync('DELETE FROM settings WHERE key = ?', MARKER_KEY);
}
