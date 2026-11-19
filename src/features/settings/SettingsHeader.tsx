import { Feather } from '@react-native-vector-icons/feather';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

export function SettingsHeader({ title }: { title: string }) {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.row}>
    <Pressable accessibilityRole="button" accessibilityLabel="뒤로가기" style={styles.back} onPress={() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }}>
      <Feather name="chevron-left" size={15} color={theme.colors.back} accessible={false} /><AppText style={styles.backLabel}>돌아가기</AppText>
    </Pressable>
    <AppText variant="caption">{title}</AppText>
    <View style={styles.spacer} />
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.lg },
  back: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 44, minWidth: 80, justifyContent: 'center' },
  backLabel: { color: theme.colors.back },
  spacer: { width: 80 },
});
