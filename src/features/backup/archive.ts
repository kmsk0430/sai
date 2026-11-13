import { File, FileMode, type FileHandle, type Directory } from 'expo-file-system';
import { Unzip, Zip, ZipPassThrough } from 'fflate';
import { isPhotoPath } from '@/features/photos/storage';
import { BACKUP_LIMITS } from '@/features/backup/manifest';

const CHUNK_SIZE = 256 * 1024;
export type BackupProgress = (message: string) => void;

export async function writeArchive(destination: File, sources: { name: string; file: File }[], progress: BackupProgress) {
  destination.create();
  const output = destination.open(FileMode.WriteOnly);
  const pending: Uint8Array[] = [];
  let finished = false;
  const zip = new Zip((error, data, final) => {
    if (error) throw error;
    pending.push(data);
    finished = final;
  });
  async function flush() {
    for (const bytes of pending) await output.writeBytes(bytes);
    pending.length = 0;
  }
  try {
    for (const [index, source] of sources.entries()) {
      progress(`백업 파일을 만들고 있어요 · ${index + 1}/${sources.length}`);
      const entry = new ZipPassThrough(source.name);
      zip.add(entry);
      const input = source.file.open(FileMode.ReadOnly);
      try {
        const size = source.file.size;
        let read = 0;
        while (read < size) {
          const data = await input.readBytes(Math.min(CHUNK_SIZE, size - read));
          if (!data.length) throw new Error('사진 파일을 끝까지 읽지 못했어요.');
          read += data.length;
          entry.push(data, read === size);
          await flush();
        }
        if (!size) entry.push(new Uint8Array(), true);
      } finally { input.close(); }
      await flush();
    }
    zip.end();
    await flush();
    if (!finished) throw new Error('백업 파일을 완성하지 못했어요.');
  } finally { output.close(); }
}

// 자체 백업은 무압축 ZIP이다. 사진을 다시 압축하지 않고, 한 조각씩 읽어 메모리 사용을 제한한다.
// 다른 압축 형식은 받지 않아 압축 폭탄이 확장되기 전에 차단한다.
export async function extractArchive(source: File, directory: Directory, progress: BackupProgress): Promise<Set<string>> {
  if (!source.exists || source.size < 22 || source.size > BACKUP_LIMITS.totalBytes) throw new Error('백업은 2GB 이하의 사이 ZIP 파일을 선택해주세요.');
  const input = source.open(FileMode.ReadOnly);
  const handles = new Set<FileHandle>();
  const names = new Set<string>();
  const completed = new Set<string>();
  let total = 0;
  try {
    // 스트림 파서는 잘린 중앙 디렉터리를 놓칠 수 있어 ZIP 종료 정보도 따로 확인한다.
    input.offset = source.size - 22;
    const footer = await input.readBytes(22);
    const view = new DataView(footer.buffer, footer.byteOffset, footer.byteLength);
    if (footer.length !== 22 || view.getUint32(0, true) !== 0x06054b50 || view.getUint32(4, true) !== 0
      || view.getUint16(20, true) !== 0 || view.getUint16(8, true) !== view.getUint16(10, true)
      || view.getUint32(12, true) + view.getUint32(16, true) !== source.size - 22) throw new Error('백업 ZIP 파일이 손상됐어요.');
    const expectedEntries = view.getUint16(10, true);
    if (!expectedEntries || expectedEntries > BACKUP_LIMITS.photos + 1) throw new Error('백업의 파일 수를 확인해주세요.');
    const unzip = new Unzip((entry) => {
      const name = entry.name;
      const isManifest = name === 'manifest.json';
      if ((!isManifest && (!name.startsWith('photos/') || !isPhotoPath(name.slice(7)) || name.length > 247))
        || names.has(name) || names.size >= BACKUP_LIMITS.photos + 1 || entry.compression !== 0) {
        throw new Error('지원하지 않는 파일이나 경로가 백업에 포함돼 있어요.');
      }
      names.add(name);
      const file = new File(directory, isManifest ? name : name.slice(7));
      file.create();
      const handle = file.open(FileMode.WriteOnly);
      handles.add(handle);
      let size = 0;
      entry.ondata = (error, data, final) => {
        if (error) throw error;
        size += data.length;
        total += data.length;
        if (size > (isManifest ? BACKUP_LIMITS.manifestBytes : BACKUP_LIMITS.photoBytes) || total > BACKUP_LIMITS.totalBytes) {
          throw new Error('복원할 수 있는 백업 크기를 초과했어요.');
        }
        // 콜백은 동기식이다. 입력을 256KB로 제한하고 조각 사이의 읽기에서 UI에 양보한다.
        handle.writeBytesSync(data);
        if (final) { handle.close(); handles.delete(handle); completed.add(name); }
      };
      entry.start();
    });
    input.offset = 0;
    let read = 0;
    while (read < source.size) {
      const chunk = await input.readBytes(Math.min(CHUNK_SIZE, source.size - read));
      if (!chunk.length) throw new Error('백업을 끝까지 읽지 못했어요.');
      read += chunk.length;
      unzip.push(chunk, read === source.size);
      progress(`백업을 검사하고 있어요 · ${Math.floor(read / source.size * 100)}%`);
    }
    if (!completed.has('manifest.json') || names.size !== expectedEntries || completed.size !== names.size) throw new Error('백업 파일 일부가 없거나 손상됐어요.');
    return names;
  } finally {
    input.close();
    for (const handle of handles) handle.close();
  }
}
