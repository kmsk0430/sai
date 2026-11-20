import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { CaptureLocationSetting } from '@/features/settings/CaptureLocationSetting';
import { GalleryLocationSetting } from '@/features/settings/GalleryLocationSetting';
import { RecentPhotoLocationSetting } from '@/features/settings/RecentPhotoLocationSetting';
import { SettingsHeader } from '@/features/settings/SettingsHeader';
import { SettingsMenuRow } from '@/features/settings/SettingsMenuRow';
import { backupStatusLabel } from '@/features/backup/status';
import { useBackupStatus } from '@/features/backup/useBackupStatus';

export default function AppSettingsScreen() {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { status } = useBackupStatus();
  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <SettingsHeader title="앱 설정" />
      <SettingsMenuRow title="기록 백업과 복원" detail={status ? backupStatusLabel(status) : '사진과 글을 파일로 안전하게 보관해요.'}
        onPress={() => router.navigate('/settings/backup')} />
      <CaptureLocationSetting />
      <GalleryLocationSetting />
      <RecentPhotoLocationSetting />
    </ScrollView>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.xl },
});
