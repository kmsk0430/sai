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
  /** 사진에서 제공된 촬영 좌표. 현재 기기 위치로 대체하지 않는다. */
  coordinates?: { latitude: number; longitude: number };
}

export interface MomentRecord {
  id: string;
  memo: string;
  photos: RecordPhoto[];
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
  place?: RecordPlace;
}

export const BACKUP_FORMAT_VERSION = 1;
