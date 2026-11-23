import { StyleSheet, View } from 'react-native';
import { AppSwitch } from '@/components/AppSwitch';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

/** 설정 항목의 이름·스위치 한 줄과 그 아래 설명. */
export function SettingSwitch({ label, description, value, onValueChange, busy = false }: {
  label: string; description: string; value: boolean; onValueChange: (value: boolean) => void; busy?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  return <>
    <View style={styles.row}>
      <AppText style={styles.label}>{label}</AppText>
      <AppSwitch label={label} value={value} onValueChange={onValueChange} busy={busy} />
    </View>
    <AppText variant="caption" style={styles.description}>{description}</AppText>
  </>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md },
  label: { flex: 1, color: theme.colors.ink, fontSize: 16 },
  description: { color: theme.colors.muted },
});
