import { useEffect } from 'react';
import { AppState } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { memoryNotificationType, pauseMemoryRegions, refreshMemoryRegions, supportsPlaceMemories } from '@/features/memories/geofencing';

export function PlaceMemoryEvents() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!supportsPlaceMemories) return;
    // 기록을 저장·삭제하거나 백업을 복원한 뒤 돌아올 때 권역을 다시 계산한다.
    if (AppState.currentState === 'active') void refreshMemoryRegions().catch(() => {});
  }, [pathname]);

  useEffect(() => {
    if (!supportsPlaceMemories) {
      void pauseMemoryRegions().catch(() => {});
      return;
    }
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshMemoryRegions().catch(() => {});
    });
    function openMemory(response: Notifications.NotificationResponse) {
      const { type, recordId } = response.notification.request.content.data ?? {};
      if (type !== memoryNotificationType || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
        || typeof recordId !== 'string' || !/^[1-9]\d*$/.test(recordId)) return;
      Notifications.clearLastNotificationResponse();
      router.navigate({ pathname: '/records/[id]', params: { id: recordId } });
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(openMemory);
    const initialResponse = Notifications.getLastNotificationResponse();
    if (initialResponse) openMemory(initialResponse);
    return () => {
      appState.remove();
      subscription.remove();
    };
  }, [router]);

  return null;
}
