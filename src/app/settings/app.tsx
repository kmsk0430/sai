import { useRouter } from 'expo-router';
import { CameraGallerySaveSetting } from '@/features/settings/CameraGallerySaveSetting';
import { CaptureLocationSetting } from '@/features/settings/CaptureLocationSetting';
import { GalleryLocationSetting } from '@/features/settings/GalleryLocationSetting';
import { RecentPhotoLocationSetting } from '@/features/settings/RecentPhotoLocationSetting';
import { SettingsLayout } from '@/features/settings/SettingsLayout';
import { SettingsMenuRow } from '@/features/settings/SettingsMenuRow';
import { backupStatusLabel } from '@/features/backup/status';
import { useBackupStatus } from '@/features/backup/useBackupStatus';
import { useLock } from '@/features/lock/LockProvider';
import { lockTimeoutLabel } from '@/features/lock/pin';

export default function AppSettingsScreen() {
  const router = useRouter();
  const { status } = useBackupStatus();
  const lock = useLock();
  return <SettingsLayout title="앱 설정">
    <SettingsMenuRow title="기록 백업과 복원" detail={status ? backupStatusLabel(status) : '사진과 글을 파일로 안전하게 보관해요.'}
      onPress={() => router.navigate('/settings/backup')} />
    {lock.supported && <SettingsMenuRow title="앱 잠금" detail={lock.settings ? `켜짐 · 나간 뒤 ${lockTimeoutLabel(lock.settings.timeout)} 잠금` : '비밀번호로 사이를 잠가요.'}
      onPress={() => router.navigate('/settings/lock')} />}
    <CaptureLocationSetting />
    <CameraGallerySaveSetting />
    <GalleryLocationSetting />
    <RecentPhotoLocationSetting />
  </SettingsLayout>;
}
