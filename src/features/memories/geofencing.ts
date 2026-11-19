import { isRunningInExpoGo } from 'expo';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { listMemoryPhotos, loadMemoriesEnabled, notifyMemoryOnce, saveMemoriesEnabled } from '@/features/memories/repository';

const taskName = 'sai-place-memories';
const radius = 200;
const maxRegions = 20;
const channelId = 'place-memories';
export const memoryNotificationType = 'place-memory';
const nativeTasksAvailable = (Platform.OS === 'android' || Platform.OS === 'ios') && !isRunningInExpoGo();
// 실기기 검증과 출시 여부가 결정되기 전까지 새 등록과 알림 발송을 중지한다.
const placeMemoriesEnabled = false;
export const supportsPlaceMemories = nativeTasksAvailable && placeMemoriesEnabled;

export async function pauseMemoryRegions() {
  if (nativeTasksAvailable && await TaskManager.isTaskRegisteredAsync(taskName)) {
    await TaskManager.unregisterTaskAsync(taskName);
  }
}

type Point = Pick<Location.LocationRegion, 'latitude' | 'longitude'>;

function nearby(a: Point, b: Point) {
  const radians = Math.PI / 180;
  const latitude = (b.latitude - a.latitude) * radians;
  const longitude = (b.longitude - a.longitude) * radians;
  const haversine = Math.sin(latitude / 2) ** 2
    + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(longitude / 2) ** 2;
  return haversine <= Math.sin(radius / (2 * 6371000)) ** 2;
}

function canNotify(permission: Notifications.NotificationPermissionsStatus) {
  return permission.granted || permission.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(operation: () => Promise<T>) {
  const result = queue.then(operation);
  queue = result.catch(() => {});
  return result;
}

async function updateRegions(enabled: boolean) {
  const registered = await TaskManager.isTaskRegisteredAsync(taskName);
  const permitted = enabled && (await Location.getBackgroundPermissionsAsync()).granted
    && canNotify(await Notifications.getPermissionsAsync());
  const regions: Location.LocationRegion[] = [];
  if (permitted) {
    for (const point of await listMemoryPhotos(new Date())) {
      if (regions.some((region) => nearby(region, point))) continue;
      const { latitude, longitude } = point;
      regions.push({
        identifier: `${latitude},${longitude}`, latitude, longitude, radius,
        notifyOnEnter: true, notifyOnExit: false,
      });
      if (regions.length === maxRegions) break;
    }
  }
  if (!regions.length) {
    if (registered) await TaskManager.unregisterTaskAsync(taskName);
    return 0;
  }

  // 다시 등록하면 기기가 이미 안에 있는 권역의 초기 진입 이벤트를 받을 수 있다.
  const current = registered ? await TaskManager.getTaskOptionsAsync<{ regions?: Location.LocationRegion[] } | null>(taskName) : null;
  if (JSON.stringify(current?.regions?.map((region: Location.LocationRegion) => region.identifier))
    !== JSON.stringify(regions.map((region) => region.identifier))) {
    await Location.startGeofencingAsync(taskName, regions);
  }
  return regions.length;
}

export function refreshMemoryRegions() {
  if (!supportsPlaceMemories) return Promise.resolve(0);
  return serialize(async () => updateRegions(await loadMemoriesEnabled()));
}

export async function configurePlaceMemories(enabled: boolean) {
  if (!supportsPlaceMemories) return { enabled: false, count: 0 };
  if (enabled) {
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (!foreground.granted || foreground.android?.accuracy === 'coarse') return { enabled: false, count: 0 };
    const background = await Location.requestBackgroundPermissionsAsync();
    if (!background.granted) return { enabled: false, count: 0 };
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(channelId, {
        name: '장소 회고 알림', importance: AndroidImportance.DEFAULT,
      });
    }
    if (!canNotify(await Notifications.requestPermissionsAsync())) return { enabled: false, count: 0 };
  }

  return serialize(async () => {
    if (!enabled) {
      await saveMemoriesEnabled(false);
      await updateRegions(false);
      return { enabled: false, count: 0 };
    }
    // 새 등록과 함께 도착한 이벤트는 설정 저장 이후에 처리한다.
    const count = await updateRegions(true);
    try {
      await saveMemoriesEnabled(true);
    } catch (error) {
      await updateRegions(false).catch(() => {});
      throw error;
    }
    return { enabled: true, count };
  });
}

if (supportsPlaceMemories) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });

}

if (nativeTasksAvailable) {
  TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
    taskName, async ({ data, error }) => {
      if (!supportsPlaceMemories) { await pauseMemoryRegions(); return; }
      if (error || data?.eventType !== Location.GeofencingEventType.Enter) return;
      await serialize(async () => {
        if (!await loadMemoriesEnabled() || !canNotify(await Notifications.getPermissionsAsync())) return;
        const now = new Date();
        const photos = await listMemoryPhotos(now);
        const photo = photos.find((candidate) => nearby(candidate, data.region));
        if (!photo) return;
        await notifyMemoryOnce(photo, now, () => Notifications.scheduleNotificationAsync({
          content: {
            title: '이 근처에서 남긴 기록이 있어요',
            body: '사이에 담아 둔 지난 순간을 다시 만나보세요.',
            data: { type: memoryNotificationType, recordId: photo.recordId },
          },
          trigger: Platform.OS === 'android' ? { channelId } : null,
        }));
      });
    },
  );
}
