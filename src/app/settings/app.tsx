import { useRouter } from 'expo-router';
import { CaptureLocationSetting } from '@/features/settings/CaptureLocationSetting';
import { GalleryLocationSetting } from '@/features/settings/GalleryLocationSetting';
import { RecentPhotoLocationSetting } from '@/features/settings/RecentPhotoLocationSetting';
import { SettingsLayout } from '@/features/settings/SettingsLayout';
import { SettingsMenuRow } from '@/features/settings/SettingsMenuRow';
import { backupStatusLabel } from '@/features/backup/status';
import { useBackupStatus } from '@/features/backup/useBackupStatus';

export default function AppSettingsScreen() {
  const router = useRouter();
  const { status } = useBackupStatus();
  return <SettingsLayout title="앱 설정">
    <SettingsMenuRow title="기록 백업과 복원" detail={status ? backupStatusLabel(status) : '사진과 글을 파일로 안전하게 보관해요.'}
      onPress={() => router.navigate('/settings/backup')} />
    <CaptureLocationSetting />
    <GalleryLocationSetting />
    <RecentPhotoLocationSetting />
  </SettingsLayout>;
}
