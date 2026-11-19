import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@react-native-vector-icons/feather';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

export function SettingsMenuRow({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    <View style={styles.labels}>
      <AppText style={styles.title}>{title}</AppText>
      <AppText variant="caption" style={styles.detail}>{detail}</AppText>
    </View>
    <Feather name="chevron-right" size={18} color={theme.colors.muted} accessible={false} />
  </Pressable>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.md, borderBottomWidth: 1, borderColor: theme.colors.border },
  labels: { flex: 1, gap: theme.spacing.xs },
  title: { fontSize: 16, color: theme.colors.ink },
  detail: { color: theme.colors.muted },
  pressed: { opacity: 0.65 },
});
