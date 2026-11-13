import type { MomentRecord } from '@/features/records/types';

export interface CardOptions { photo: boolean; memo: boolean; place: boolean; address: boolean; }
export function buildShareCard(record: MomentRecord, options: CardOptions) {
  const characters = Array.from(record.memo);
  return {
    // 공유 모델에는 촬영 좌표·EXIF를 넘기지 않는다. 이미지의 표시 경로만 필요하다.
    photo: options.photo && record.photos[0] ? { id: record.photos[0].id, relativePath: record.photos[0].relativePath } : undefined,
    memo: options.memo ? characters.slice(0, 300).join('') + (characters.length > 300 ? '…' : '') : '',
    place: options.place ? record.place?.name ?? '' : '',
    address: options.address ? record.place?.address ?? '' : '',
    date: new Date(record.occurredAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }),
  };
}
export type ShareCardContent = ReturnType<typeof buildShareCard>;
export function hasCardContent(card: ShareCardContent) {
  return !!(card.photo || card.memo || card.place || card.address);
}
