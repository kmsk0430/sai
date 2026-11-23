import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

/** 앱을 켤 때 필요한 설정을 읽는 동안, 또는 읽지 못했을 때 화면 대신 보여준다. */
export function StartupStatus({ failed, message, loadingLabel, onRetry }: {
  failed: boolean; message: string; loadingLabel: string; onRetry: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  return <View style={styles.startup}>
    {failed ? <>
      <AppText accessibilityRole="alert" style={styles.message}>{message}</AppText>
      <Pressable accessibilityRole="button" style={styles.retry} onPress={onRetry}>
        <AppText style={styles.message}>다시 시도</AppText>
      </Pressable>
    </> : <ActivityIndicator accessibilityLabel={loadingLabel} color={theme.colors.olive} />}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  startup: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md },
  message: { color: theme.colors.olive, textAlign: 'center', lineHeight: 24 },
  retry: { padding: theme.spacing.md, minHeight: 48 },
});
