import { getDatabase } from '@/lib/database';

const enabledKey = 'place-memories';
const monthKey = 'place-memories-month';
const sentPrefix = 'place-memory-sent:';
const minimumAgeMs = 24 * 60 * 60 * 1000;

export interface MemoryPhoto {
  recordId: string;
  historyKey: string;
  latitude: number;
  longitude: number;
}

export async function loadMemoriesEnabled() {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', enabledKey);
  return row?.value === 'on';
}

export async function saveMemoriesEnabled(enabled: boolean) {
  const db = await getDatabase();
  await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    enabledKey, enabled ? 'on' : 'off');
}

export async function listMemoryPhotos(now: Date) {
  const db = await getDatabase();
  return db.getAllAsync<MemoryPhoto>(`
    SELECT CAST(r.id AS TEXT) AS recordId, ? || r.id || ':' || r.created_at AS historyKey,
      json_extract(p.value, '$.coordinates.latitude') AS latitude,
      json_extract(p.value, '$.coordinates.longitude') AS longitude
    FROM records r, json_each(r.photos_json) p
    WHERE r.occurred_at <= ?
      AND json_type(p.value, '$.coordinates.latitude') IN ('integer', 'real')
      AND json_type(p.value, '$.coordinates.longitude') IN ('integer', 'real')
      AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
      AND (latitude != 0 OR longitude != 0)
      AND NOT EXISTS (SELECT 1 FROM settings s WHERE s.key = ? || r.id || ':' || r.created_at)
    ORDER BY r.occurred_at DESC, r.id DESC, p.key
  `, sentPrefix, new Date(now.getTime() - minimumAgeMs).toISOString(), sentPrefix);
}

export async function notifyMemoryOnce(photo: MemoryPhoto, now: Date, notify: () => Promise<string>) {
  const db = await getDatabase();
  const month = `${now.getFullYear()}-${now.getMonth() + 1}`;
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const claim = await transaction.runAsync(`
      INSERT INTO settings (key, value)
      SELECT ?, ? WHERE EXISTS (SELECT 1 FROM settings WHERE key = ? AND value = 'on')
        AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ? AND value = ?)
        AND NOT EXISTS (SELECT 1 FROM settings WHERE key = ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `, monthKey, month, enabledKey, monthKey, month, photo.historyKey);
    if (!claim.changes) return;
    await transaction.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', photo.historyKey, month);
    await notify();
  });
}
