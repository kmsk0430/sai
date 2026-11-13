import type { RecordPhoto } from '@/features/records/types';

export const MAX_RECORD_PHOTOS = 10;

export interface PhotoInput extends RecordPhoto {
  /** 새로 선택한 사진의 임시 경로. DB에는 저장하지 않는다. */
  sourceUri?: string;
}
