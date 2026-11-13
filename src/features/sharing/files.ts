import { Directory, File, Paths } from 'expo-file-system';

const DAY = 24 * 60 * 60 * 1000;
const folder = () => new Directory(Paths.cache, 'share-cards');

export function cleanupShareCards(now = Date.now()) {
  try {
    const directory = folder();
    if (!directory.exists) return;
    for (const entry of directory.list()) {
      if (!(entry instanceof File)) continue;
      const match = /^sai-(\d+)-[a-z0-9]+\.png$/.exec(entry.name);
      if (match && now - Number(match[1]) > DAY) {
        try { entry.delete(); } catch { /* 다음 공유 시 다시 정리한다. */ }
      }
    }
  } catch { /* 캐시 정리 실패로 공유를 막지 않는다. */ }
}

export async function keepShareCard(uri: string): Promise<File> {
  const directory = folder();
  directory.create({ idempotent: true, intermediates: true });
  const file = new File(directory, `sai-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
  try {
    await new File(uri).copy(file);
    if (!file.exists || !file.size) throw new Error('공유 이미지를 만들지 못했어요.');
    return file;
  } catch (error) {
    removeShareCard(file);
    throw error;
  }
}

export function removeShareCard(file: File) {
  try { if (file.exists) file.delete(); } catch { /* 만료 캐시는 다음 공유 시 정리한다. */ }
}
