import { Directory, File, Paths } from 'expo-file-system';
import { getDocumentAsync } from 'expo-document-picker';
import { withExternalFlow } from '@/features/lock/externalFlow';
import { getDatabase } from '@/lib/database';
import { withRecordStorageLock } from '@/features/records/repository';
import { BACKUP_FORMAT_VERSION, type MomentRecord } from '@/features/records/types';
import { cleanupPhotoFiles, getPhotoUri } from '@/features/photos/storage';
import { BACKUP_LIMITS, validateManifest, type BackupManifest } from '@/features/backup/manifest';
import { extractArchive, writeArchive, type BackupProgress } from '@/features/backup/archive';

const DAY = 24 * 60 * 60 * 1000;
const cacheRoot = () => new Directory(Paths.cache, 'backups');
const token = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function discardBackup(directory: Directory) {
  try { if (directory.exists) directory.delete(); } catch { /* 다음 백업 때 만료된 임시 폴더를 정리한다. */ }
}

function workspace() {
  const root = cacheRoot();
  root.create({ intermediates: true, idempotent: true });
  for (const entry of root.list()) {
    const match = /^(\d+)-[a-z0-9]+$/.exec(entry.name);
    if (entry instanceof Directory && match && Date.now() - Number(match[1]) > DAY) discardBackup(entry);
  }
  const directory = new Directory(root, token());
  directory.create();
  return directory;
}

function requireSpace(bytes: number) {
  if (Paths.availableDiskSpace < bytes + 32 * 1024 * 1024) throw new Error('기기 저장 공간이 부족해요. 공간을 확보한 뒤 다시 시도해주세요.');
}

interface SnapshotRow {
  id: number; memo: string; occurredAt: string; createdAt: string; updatedAt: string;
  photos: string; place: string | null; isFavorite: number;
}

export function createBackup(progress: BackupProgress): Promise<File> {
  return withRecordStorageLock(async () => {
    const directory = workspace();
    try {
      progress('기록과 사진을 확인하고 있어요.');
      const database = await getDatabase();
      const rows = await database.getAllAsync<SnapshotRow>(
        'SELECT id, memo, occurred_at AS occurredAt, created_at AS createdAt, updated_at AS updatedAt, photos_json AS photos, place_json AS place, is_favorite AS isFavorite FROM records ORDER BY id',
      );
      if (rows.length > BACKUP_LIMITS.records) throw new Error('한 번에 백업할 수 있는 기록은 10,000개까지예요.');
      const sequence = await database.getFirstAsync<{ seq: number }>("SELECT seq FROM sqlite_sequence WHERE name = 'records'");
      const records = rows.map((row) => ({ ...row, id: String(row.id), isFavorite: row.isFavorite === 1, photos: JSON.parse(row.photos) as unknown,
        place: row.place === null ? undefined : JSON.parse(row.place) as unknown }));
      // 파일 경로 검증 전에 기기의 파일에 접근하지 않는다.
      const preliminary = validateManifest({ format: 'sai-backup', version: BACKUP_FORMAT_VERSION,
        exportedAt: new Date().toISOString(), recordSequence: Math.max(sequence?.seq ?? 0, ...rows.map((row) => row.id)), records,
        files: records.flatMap((row) => {
          if (!Array.isArray(row.photos)) throw new Error('사진 연결 정보를 읽지 못했어요.');
          return row.photos.map((photo: { relativePath?: unknown }) => ({ path: photo?.relativePath, size: 1, md5: '0'.repeat(32) }));
        }),
      });
      const files = [];
      for (const [index, photo] of preliminary.records.flatMap((row) => row.photos).entries()) {
        progress(`사진을 확인하고 있어요 · ${index + 1}`);
        const file = new File(getPhotoUri(photo));
        if (!file.exists || !file.size) throw new Error('누락되거나 읽을 수 없는 사진이 있어 백업을 중단했어요.');
        if (file.size > BACKUP_LIMITS.photoBytes) throw new Error('사진 한 장의 백업 용량은 100MB까지예요.');
        const md5 = file.md5;
        if (!md5) throw new Error('사진의 무결성을 확인하지 못했어요.');
        files.push({ path: photo.relativePath, size: file.size, md5 });
        // 해시 계산 사이에 화면의 진행 안내를 갱신한다.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      const manifest = validateManifest({ ...preliminary, files });
      const metadata = new File(directory, 'manifest.json');
      await metadata.write(JSON.stringify(manifest));
      const estimatedSize = metadata.size + files.reduce((sum, file) => sum + file.size, 0) + (files.length + 1) * 512;
      if (metadata.size > BACKUP_LIMITS.manifestBytes || estimatedSize > BACKUP_LIMITS.totalBytes) throw new Error('백업 용량은 2GB, 기록 정보는 16MB까지 지원해요.');
      requireSpace(estimatedSize);
      const output = new File(directory, `sai-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`);
      await writeArchive(output, [{ name: 'manifest.json', file: metadata },
        ...manifest.records.flatMap((row) => row.photos).map((photo) => ({ name: `photos/${photo.relativePath}`, file: new File(getPhotoUri(photo)) }))], progress);
      return output;
    } catch (error) {
      discardBackup(directory);
      throw error;
    }
  });
}

export interface PreparedBackup {
  directory: Directory;
  manifest: BackupManifest;
  currentRecordCount: number;
}

async function verifyPhotos(directory: Directory, manifest: BackupManifest, progress: BackupProgress) {
  for (const [index, expected] of manifest.files.entries()) {
    progress(`사진을 검사하고 있어요 · ${index + 1}/${manifest.files.length}`);
    const file = new File(directory, expected.path);
    if (!file.exists || file.size !== expected.size || file.md5 !== expected.md5) throw new Error('사진이 누락됐거나 손상돼 복원할 수 없어요.');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

export async function prepareBackup(progress: BackupProgress): Promise<PreparedBackup | null> {
  const result = await withExternalFlow(() => getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: true }));
  if (result.canceled) return null;
  const source = new File(result.assets[0].uri);
  try { return await inspectBackupFile(source, progress); }
  finally {
    // DocumentPicker가 만든 복사본만 지운다. 사용자가 고른 원본은 그대로 둔다.
    if (source.uri.startsWith(Paths.cache.uri)) {
      try { if (source.exists) source.delete(); } catch { /* OS 캐시 정리에 맡긴다. */ }
    }
  }
}

export async function inspectBackupFile(source: File, progress: BackupProgress): Promise<PreparedBackup> {
  let directory: Directory | undefined;
  try {
    requireSpace(source.size * 2);
    directory = workspace();
    const names = await extractArchive(source, directory, progress);
    const manifest = validateManifest(JSON.parse(await new File(directory, 'manifest.json').text()) as unknown);
    if (names.size !== manifest.files.length + 1 || manifest.files.some((file) => !names.has(`photos/${file.path}`))) {
      throw new Error('백업의 사진 목록과 실제 파일이 일치하지 않아요.');
    }
    await verifyPhotos(directory, manifest, progress);
    const database = await getDatabase();
    const current = await database.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM records');
    return { directory, manifest, currentRecordCount: current?.count ?? 0 };
  } catch (error) {
    if (directory) discardBackup(directory);
    throw error;
  }
}

export function restoreBackup(prepared: PreparedBackup, progress: BackupProgress): Promise<void> {
  return withRecordStorageLock(async () => {
    const manifest = validateManifest(prepared.manifest);
    await verifyPhotos(prepared.directory, manifest, progress);
    requireSpace(manifest.files.reduce((sum, file) => sum + file.size, 0));
    const photosDirectory = new Directory(Paths.document, 'photos');
    photosDirectory.create({ intermediates: true, idempotent: true });
    const replacements = new Map<string, string>();
    const created: File[] = [];
    let committed = false;
    try {
      const prefix = token();
      for (const [index, item] of manifest.files.entries()) {
        progress(`사진을 복원하고 있어요 · ${index + 1}/${manifest.files.length}`);
        const extension = item.path.split('.').pop();
        const path = `restore-${prefix}-${index}.${extension}`;
        const destination = new File(photosDirectory, path);
        created.push(destination);
        await new File(prepared.directory, item.path).copy(destination);
        if (destination.size !== item.size || destination.md5 !== item.md5) throw new Error('사진 복사에 실패했어요. 기존 기록은 유지돼요.');
        replacements.set(item.path, path);
      }
      const records: MomentRecord[] = manifest.records.map((row) => ({ ...row,
        photos: row.photos.map((photo) => ({ ...photo, relativePath: replacements.get(photo.relativePath)! })),
      }));
      progress('기록을 복원하고 있어요.');
      const database = await getDatabase();
      // 새 파일을 별도 이름으로 모두 준비한 뒤 DB만 한 번에 교체한다.
      // 중간 종료 시 커밋 전에는 기존 기록, 커밋 후에는 완성된 새 기록이 남는다.
      await database.withExclusiveTransactionAsync(async (transaction) => {
        await transaction.runAsync('DELETE FROM records');
        for (const record of records) {
          await transaction.runAsync('INSERT INTO records (id, memo, occurred_at, created_at, updated_at, photos_json, place_json, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            Number(record.id), record.memo, record.occurredAt, record.createdAt, record.updatedAt, JSON.stringify(record.photos), record.place ? JSON.stringify(record.place) : null, record.isFavorite ? 1 : 0);
        }
        await transaction.runAsync("DELETE FROM sqlite_sequence WHERE name = 'records'");
        await transaction.runAsync("INSERT INTO sqlite_sequence (name, seq) VALUES ('records', ?)", manifest.recordSequence);
      });
      committed = true;
      try { cleanupPhotoFiles(new Set(replacements.values())); } catch { /* 커밋 후 정리 실패를 복원 실패로 알리지 않는다. 다음 실행에서 정리한다. */ }
    } finally {
      if (!committed) {
        // COMMIT 후 연결 종료가 실패해도 DB가 참조하는 복원 사진은 지우지 않는다.
        // DB를 확인할 수 없으면 보존하고 다음 실행의 고아 파일 정리에 맡긴다.
        try {
          const database = await getDatabase();
          const rows = await database.getAllAsync<{ photos: string }>('SELECT photos_json AS photos FROM records');
          const referenced = new Set(rows.flatMap((row) => (JSON.parse(row.photos) as { relativePath: string }[]).map((photo) => photo.relativePath)));
          for (const file of created) {
            if (!referenced.has(file.name)) {
              try { if (file.exists) file.delete(); } catch { /* 다음 앱 실행 시 고아 파일을 정리한다. */ }
            }
          }
        } catch { /* 커밋 여부를 확인할 수 없으면 사진을 보존한다. */ }
      }
    }
  });
}
