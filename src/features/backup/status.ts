import { getDatabase } from '@/lib/database';

const LAST_BACKUP_AT_KEY = 'last-backup-at';
const LAST_BACKUP_KIND_KEY = 'last-backup-kind';
const DAY = 24 * 60 * 60 * 1000;

/** file은 공유창으로 내보낸 ZIP, drive는 Google Drive 업로드. */
export type BackupKind = 'file' | 'drive';
export interface BackupStatus {
  /** 한 번도 백업하지 않았으면 null. */
  lastAt: string | null;
  kind: BackupKind | null;
  /** 마지막 백업 뒤에 새로 남긴 기록 수. 백업한 적이 없으면 전체 기록 수. */
  newRecords: number;
}

export async function loadBackupStatus(): Promise<BackupStatus> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings WHERE key IN (?, ?)', LAST_BACKUP_AT_KEY, LAST_BACKUP_KIND_KEY);
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const saved = values.get(LAST_BACKUP_AT_KEY);
  const lastAt = saved && Number.isFinite(Date.parse(saved)) ? saved : null;
  const kind = values.get(LAST_BACKUP_KIND_KEY);
  const count = await database.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM records WHERE created_at > ?', lastAt ?? '');
  return { lastAt, kind: lastAt && (kind === 'file' || kind === 'drive') ? kind : null, newRecords: count?.count ?? 0 };
}

/**
 * 백업 설정은 기록과 달리 복원으로 덮어쓰지 않는 기기 설정이다. 앱을 다시 설치하면 사라지므로
 * 새 기기에서는 다시 '백업한 적 없음'으로 시작한다.
 */
export async function markBackedUp(kind: BackupKind, now = new Date()) {
  const database = await getDatabase();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    for (const [key, value] of [[LAST_BACKUP_AT_KEY, now.toISOString()], [LAST_BACKUP_KIND_KEY, kind]]) {
      await transaction.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
    }
  });
}

/** 설정 메뉴에 한 줄로 보여주는 상태. 날짜가 바뀐 횟수로 센다. */
export function backupStatusLabel(status: Pick<BackupStatus, 'lastAt'>, now = new Date()) {
  if (!status.lastAt) return '아직 백업한 적 없어요';
  const last = new Date(status.lastAt);
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    - new Date(last.getFullYear(), last.getMonth(), last.getDate()).getTime()) / DAY);
  return days <= 0 ? '오늘 백업했어요' : days === 1 ? '마지막 백업 어제' : `마지막 백업 ${days}일 전`;
}
