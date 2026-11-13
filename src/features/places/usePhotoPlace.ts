import { useEffect, useState } from 'react';
import type { RecordPlace } from '@/features/records/types';
import { createPhotoPlaceController, type PhotoPlaceState } from '@/features/places/photoPlace';

export function usePhotoPlace(initialPlace: RecordPlace | undefined) {
  const [state, setState] = useState<PhotoPlaceState>({ place: initialPlace, looking: false, canRetry: false, notice: '' });
  const [controller] = useState(() => createPhotoPlaceController(initialPlace, setState));
  useEffect(() => {
    controller.activate();
    return () => controller.dispose();
  }, [controller]);
  return { ...state, ...controller };
}
