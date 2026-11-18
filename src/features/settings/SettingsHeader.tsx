import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

export function SettingsHeader({ title }: { title: string }) {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.row}>
    <Pressable accessibilityRole="button" accessibilityLabel="뒤로가기" style={styles.back} onPress={() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }}>
      <AppText style={styles.backLabel}>‹ 돌아가기</AppText>
    </Pressable>
    <AppText variant="caption">{title}</AppText>
    <View style={styles.spacer} />
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.lg },
  back: { minHeight: 44, minWidth: 80, justifyContent: 'center' },
  backLabel: { color: theme.colors.back },
  spacer: { width: 80 },
});
