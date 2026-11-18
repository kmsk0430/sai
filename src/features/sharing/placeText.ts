import type { ShareCardContent } from '@/features/sharing/card';

export function buildPlaceShareText({ place, address }: Pick<ShareCardContent, 'place' | 'address'>) {
  // 링크도 공개된 주소에서만 만든다. 저장된 좌표나 장소 ID는 공유 모델에 필요하지 않다.
  const query = encodeURIComponent(address.replace(/[\uD800-\uDFFF]/gu, '\uFFFD'));
  const url = address ? `https://www.google.com/maps/search/?api=1&query=${query}` : '';
  const mapLink = url.length <= 2048 ? url : '';
  return { mapLink, message: [place, address, mapLink].filter(Boolean).join('\n') };
}
