export type LocationSource = 'estimated' | 'selected' | 'manual';

export interface RecordPlace {
  name?: string;
  address?: string;
  coordinates?: { latitude: number; longitude: number };
  source: LocationSource;
  provider?: 'kakao';
  providerPlaceId?: string;
}

export interface RecordPhoto {
  id: string;
  /** 앱의 영구 사진 폴더를 기준으로 한 상대 경로. 캐시 URI는 저장하지 않는다. */
  relativePath: string;
  width?: number;
  height?: number;
  capturedAt?: string;
  /** 사진 메타데이터 또는 앱 내 촬영 당시의 좌표. 방금 찍은 갤러리 사진에만 사용자의 선택에 따라 추가 당시 위치를 넣는다. */
  coordinates?: { latitude: number; longitude: number };
}

export interface MomentRecord {
  id: string;
  memo: string;
  isFavorite: boolean;
  photos: RecordPhoto[];
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
  place?: RecordPlace;
}

export const BACKUP_FORMAT_VERSION = 2;
