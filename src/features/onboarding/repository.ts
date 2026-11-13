import { getDatabase } from '@/lib/database';
import { requestCaptureLocationPermission } from '@/features/photos/captureLocation';

const ONBOARDING_KEY = 'onboarding-completed';

export async function hasCompletedOnboarding(): Promise<boolean> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', ONBOARDING_KEY);
  return row?.value === '1';
}

export async function completeOnboarding(enableLocation: boolean): Promise<void> {
  let granted = false;
  if (enableLocation) {
    try { granted = await requestCaptureLocationPermission(); }
    catch { /* 권한 서비스를 사용할 수 없어도 위치 없이 앱을 시작할 수 있게 한다. */ }
  }
  const database = await getDatabase();
  // 완료 여부와 위치 선택을 함께 저장해 일부 설정만 반영되는 것을 막는다.
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      'capture-location', granted ? 'on' : 'off');
    await transaction.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      ONBOARDING_KEY, '1');
  });
}
