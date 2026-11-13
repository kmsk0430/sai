import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

let databasePromise: Promise<SQLiteDatabase> | undefined;

async function initializeDatabase() {
  const database = await openDatabaseAsync('sai.db');
  try {
    await database.execAsync('PRAGMA journal_mode = WAL;');
    const version = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if ((version?.user_version ?? 0) > 5) {
      throw new Error('지원하지 않는 DB 버전입니다.');
    }
    if (!version?.user_version) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(`
          CREATE TABLE records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            memo TEXT NOT NULL CHECK(length(trim(memo)) > 0),
            occurred_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          CREATE INDEX records_timeline ON records(occurred_at DESC, id DESC);
          PRAGMA user_version = 1;
        `);
      });
    }
    if ((version?.user_version ?? 0) < 2) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(`
          CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
          PRAGMA user_version = 2;
        `);
      });
    }
    if ((version?.user_version ?? 0) < 3) {
      await database.withTransactionAsync(async () => {
        // 사진만 있는 기록을 허용하되 기존 글과 ID·시각은 그대로 옮긴다.
        await database.execAsync(`
          CREATE TABLE records_with_photos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            memo TEXT NOT NULL,
            occurred_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            photos_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(photos_json)),
            CHECK(length(trim(memo)) > 0 OR json_array_length(photos_json) > 0)
          );
          INSERT INTO records_with_photos (id, memo, occurred_at, created_at, updated_at)
            SELECT id, memo, occurred_at, created_at, updated_at FROM records;
          DROP TABLE records;
          ALTER TABLE records_with_photos RENAME TO records;
          CREATE INDEX records_timeline ON records(occurred_at DESC, id DESC);
          PRAGMA user_version = 3;
        `);
      });
    }
    if ((version?.user_version ?? 0) < 4) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(`
          ALTER TABLE records ADD COLUMN place_json TEXT CHECK(place_json IS NULL OR json_valid(place_json));
          PRAGMA user_version = 4;
        `);
      });
    }
    if ((version?.user_version ?? 0) < 5) {
      await database.withTransactionAsync(async () => {
        await database.execAsync(`
          ALTER TABLE records ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0 CHECK(is_favorite IN (0, 1));
          CREATE INDEX records_favorites ON records(is_favorite, occurred_at DESC, id DESC);
          PRAGMA user_version = 5;
        `);
      });
    }
    return database;
  } catch (error) {
    await database.closeAsync();
    throw error;
  }
}

export function getDatabase() {
  // 초기화 요청을 공유하고, 실패하면 다음 시도에서 다시 연결한다.
  databasePromise ??= initializeDatabase().catch((error: unknown) => {
    databasePromise = undefined;
    throw error;
  });
  return databasePromise;
}
