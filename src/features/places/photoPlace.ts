import type { RecordPhoto, RecordPlace } from '@/features/records/types';
import { lookupPhotoAddress, type AddressResult } from '@/features/places/photoAddress';

export interface PhotoPlaceState { place?: RecordPlace; looking: boolean; canRetry: boolean; notice: string }

// 사진 추가/제거와 사용자 입력 이벤트에 따라 조회한다. 수정 화면을 여는 것만으로는 조회하지 않는다.
export function createPhotoPlaceController(initialPlace: RecordPlace | undefined, notify: (state: PhotoPlaceState) => void,
  lookup: typeof lookupPhotoAddress = lookupPhotoAddress) {
  let place = initialPlace;
  let manual = !!initialPlace;
  let pinned: RecordPhoto | undefined;
  let request: AbortController | undefined;
  let looking = false;
  let notice = '';
  let disposed = false;
  function publish() { if (!disposed) notify({ place, looking, canRetry: !!pinned && !place && !looking, notice }); }
  function cancel() { request?.abort(); request = undefined; looking = false; }

  async function resolve(explicit: boolean) {
    if (!pinned?.coordinates || disposed) return;
    const photo = pinned;
    cancel();
    const controller = new AbortController();
    request = controller;
    looking = true;
    notice = '';
    if (explicit) manual = false;
    publish();
    let result: AddressResult;
    try { result = await lookup(photo.coordinates!, controller.signal); }
    catch { result = { status: 'failed' }; }
    if (controller.signal.aborted || manual || disposed || pinned?.id !== photo.id) return;
    looking = false;
    if (result.status === 'found') place = { address: result.address, coordinates: photo.coordinates, source: 'estimated' };
    else if (explicit) notice = result.status === 'permission'
      ? '주소 변환에 필요한 위치 권한이 없어요. 장소를 직접 입력하거나 촬영 위치 설정에서 권한을 허용할 수 있어요.'
      : '주소를 찾지 못했어요. 사진은 그대로 남고 장소는 직접 입력할 수 있어요.';
    publish();
  }

  return {
    photosAdded(photos: readonly RecordPhoto[]) {
      if (manual || pinned || place || disposed) return;
      pinned = photos.find((photo) => photo.coordinates);
      if (pinned) void resolve(false);
    },
    photoRemoved(id: string) {
      if (pinned?.id !== id) return;
      cancel(); pinned = undefined; notice = '';
      if (!manual) place = undefined;
      publish();
    },
    /** 사진 좌표를 새 장소 기준으로 받을 수 있는 상태인지. 직접 정한 장소나 이미 고정된 사진이 있으면 받지 않는다. */
    acceptsPhotoLocation() { return !manual && !pinned && !place && !disposed; },
    changePlace(next: RecordPlace | undefined) { cancel(); manual = true; place = next; notice = ''; publish(); },
    pause() { cancel(); publish(); },
    retry() { if (!place && !looking) void resolve(true); },
    activate() { disposed = false; },
    dispose() { disposed = true; cancel(); },
  };
}
