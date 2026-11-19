import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AppTheme } from '@/constants/theme';
import { typographyPresets } from '@/constants/typography';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { SettingsHeader } from '@/features/settings/SettingsHeader';
import { SettingsMenuRow } from '@/features/settings/SettingsMenuRow';
import { backupStatusLabel } from '@/features/backup/status';
import { useBackupStatus } from '@/features/backup/useBackupStatus';
import { useTypography } from '@/features/settings/TypographyProvider';

const modeLabels = { system: '시스템 모드', light: '라이트 모드', dark: '다크 모드' };

export default function SettingsScreen() {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { mode } = useTheme();
  const { selected } = useTypography();
  const { status } = useBackupStatus();
  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <SettingsHeader title="설정" />
      <SettingsMenuRow title="화면과 글꼴" detail={`${modeLabels[mode]} · ${typographyPresets[selected].name}`}
        onPress={() => router.navigate('/settings/appearance')} />
      <SettingsMenuRow title="앱 설정" detail={status ? `${backupStatusLabel(status)} · 사진 위치` : '기록 백업과 복원, 사진 위치'}
        onPress={() => router.navigate('/settings/app')} />
    </ScrollView>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.xl },
});
