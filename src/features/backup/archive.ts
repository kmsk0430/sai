import { File, FileMode, type Directory } from 'expo-file-system';
import { strFromU8, Zip, ZipPassThrough } from 'fflate';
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

// 무압축 ZIP의 중앙 디렉터리에 있는 크기로 읽는다. 스트림 끝 표시를 사진에서
// 검색하면 정상 사진 속 ZIP 시그니처를 파일 경계로 잘못 해석할 수 있다.
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});

export async function extractArchive(source: File, directory: Directory, progress: BackupProgress): Promise<Set<string>> {
  if (!source.exists || source.size < 22 || source.size > BACKUP_LIMITS.totalBytes) throw new Error('백업은 2GB 이하의 사이 ZIP 파일을 선택해주세요.');
  const input = source.open(FileMode.ReadOnly);
  const names = new Set<string>();
  const damaged = () => new Error('백업 ZIP 파일이 손상됐어요.');
  async function readAt(offset: number, size: number) {
    if (offset < 0 || size < 0 || offset + size > source.size) throw damaged();
    input.offset = offset;
    const data = await input.readBytes(size);
    if (data.length !== size) throw damaged();
    return data;
  }
  const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const footer = viewOf(await readAt(source.size - 22, 22));
    const count = footer.getUint16(10, true);
    const centralSize = footer.getUint32(12, true);
    const centralStart = footer.getUint32(16, true);
    if (footer.getUint32(0, true) !== 0x06054b50 || footer.getUint32(4, true) !== 0
      || footer.getUint16(20, true) !== 0 || footer.getUint16(8, true) !== count
      || centralStart + centralSize !== source.size - 22) throw damaged();
    if (!count || count > BACKUP_LIMITS.photos + 1) throw new Error('백업의 파일 수를 확인해주세요.');
    const entries: { name: string; size: number; crc: number; offset: number; flags: number }[] = [];
    let cursor = centralStart;
    let total = 0;
    for (let index = 0; index < count; index++) {
      if (cursor + 46 > source.size - 22) throw damaged();
      const header = viewOf(await readAt(cursor, 46));
      const flags = header.getUint16(8, true);
      const size = header.getUint32(24, true);
      const nameLength = header.getUint16(28, true);
      const length = 46 + nameLength + header.getUint16(30, true) + header.getUint16(32, true);
      if (header.getUint32(0, true) !== 0x02014b50 || (flags & ~0x808) !== 0
        || header.getUint16(10, true) !== 0 || header.getUint16(34, true) !== 0
        || header.getUint32(20, true) !== size || cursor + length > source.size - 22
        || !nameLength || nameLength > 247) throw damaged();
      const name = strFromU8(await readAt(cursor + 46, nameLength));
      const isManifest = name === 'manifest.json';
      if ((!isManifest && (!name.startsWith('photos/') || !isPhotoPath(name.slice(7)))) || names.has(name)) {
        throw new Error('지원하지 않는 파일이나 경로가 백업에 포함돼 있어요.');
      }
      total += size;
      if (size > (isManifest ? BACKUP_LIMITS.manifestBytes : BACKUP_LIMITS.photoBytes) || total > BACKUP_LIMITS.totalBytes) {
        throw new Error('복원할 수 있는 백업 크기를 초과했어요.');
      }
      names.add(name);
      entries.push({ name, size, crc: header.getUint32(16, true), offset: header.getUint32(42, true), flags });
      cursor += length;
    }
    if (cursor !== centralStart + centralSize || !names.has('manifest.json')) throw damaged();
    entries.sort((a, b) => a.offset - b.offset);
    let end = 0;
    for (const [index, entry] of entries.entries()) {
      if (entry.offset !== end || entry.offset + 30 > centralStart) throw damaged();
      const local = viewOf(await readAt(entry.offset, 30));
      const nameLength = local.getUint16(26, true);
      const dataStart = entry.offset + 30 + nameLength + local.getUint16(28, true);
      if (local.getUint32(0, true) !== 0x04034b50 || local.getUint16(6, true) !== entry.flags
        || local.getUint16(8, true) !== 0 || nameLength > 247 || dataStart + entry.size > centralStart
        || strFromU8(await readAt(entry.offset + 30, nameLength)) !== entry.name) throw damaged();
      if (!(entry.flags & 8) && (local.getUint32(14, true) !== entry.crc
        || local.getUint32(18, true) !== entry.size || local.getUint32(22, true) !== entry.size)) throw damaged();
      end = dataStart + entry.size;
      if (entry.flags & 8) {
        // 스트림 작성 ZIP은 데이터 뒤에 CRC와 크기를 기록한다. 위치는 크기로 계산한다.
        const descriptorSize = (entries[index + 1]?.offset ?? centralStart) - end;
        if (descriptorSize !== 12 && descriptorSize !== 16) throw damaged();
        const signed = descriptorSize === 16;
        if (signed && viewOf(await readAt(end, 4)).getUint32(0, true) !== 0x08074b50) throw damaged();
        const descriptor = viewOf(await readAt(end + (signed ? 4 : 0), 12));
        if (descriptor.getUint32(0, true) !== entry.crc || descriptor.getUint32(4, true) !== entry.size
          || descriptor.getUint32(8, true) !== entry.size) throw damaged();
        end += descriptorSize;
      }
      if (end !== (entries[index + 1]?.offset ?? centralStart)) throw damaged();
      const file = new File(directory, entry.name === 'manifest.json' ? entry.name : entry.name.slice(7));
      file.create();
      const output = file.open(FileMode.WriteOnly);
      let crc = 0xffffffff;
      try {
        for (let read = 0; read < entry.size;) {
          const data = await readAt(dataStart + read, Math.min(CHUNK_SIZE, entry.size - read));
          for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
          await output.writeBytes(data);
          read += data.length;
          progress(`백업을 검사하고 있어요 · ${Math.floor((dataStart + read) / source.size * 100)}%`);
        }
        if (((crc ^ 0xffffffff) >>> 0) !== entry.crc) throw damaged();
      } finally { output.close(); }
    }
    return names;
  } finally { input.close(); }
}
