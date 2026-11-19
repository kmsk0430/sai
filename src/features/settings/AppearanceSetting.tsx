import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme, ThemeMode } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

const modes: { value: ThemeMode; label: string; icon: 'monitor' | 'sun' | 'moon' }[] = [
  { value: 'system', label: '시스템', icon: 'monitor' },
  { value: 'light', label: '라이트', icon: 'sun' },
  { value: 'dark', label: '다크', icon: 'moon' },
];

export function AppearanceSetting() {
  const { theme, mode, saving, selectMode } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [error, setError] = useState('');
  async function select(value: ThemeMode) {
    setError('');
    try { await selectMode(value); }
    catch { setError('화면 모드를 저장하지 못했어요. 이전 설정은 유지돼요. 다시 선택해주세요.'); }
  }
  return <View style={styles.section}>
    <AppText variant="title" style={styles.title}>나에게 편한 화면</AppText>
    <AppText variant="caption" style={styles.description}>낮에도 밤에도 편안하게.{ '\n' }사이의 화면 밝기를 골라보세요.</AppText>
    <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="화면 모드">
      {modes.map((item) => <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={`${item.label} 모드`}
        accessibilityState={{ checked: mode === item.value, disabled: saving }} disabled={saving} onPress={() => void select(item.value)}
        style={[styles.option, mode === item.value && styles.selected]}>
        <Feather name={item.icon} size={18} color={mode === item.value ? theme.colors.olive : theme.colors.muted} accessible={false} />
        <AppText style={[styles.optionLabel, mode === item.value && styles.active]}>{item.label}</AppText>
      </Pressable>)}
    </View>
    <AppText variant="caption" style={styles.description}>시스템을 고르면 기기의 화면 설정을 따라가요.</AppText>
    {saving && <ActivityIndicator accessibilityLabel="화면 모드 저장 중" color={theme.colors.olive} />}
    {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { gap: theme.spacing.sm, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.lg },
  title: { fontSize: 25, marginBottom: theme.spacing.sm },
  description: { color: theme.colors.muted, lineHeight: 23 },
  options: { flexDirection: 'row', gap: theme.spacing.sm, marginVertical: theme.spacing.sm },
  option: { flex: 1, minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10, borderRadius: theme.radius.button, borderWidth: 1, borderColor: theme.colors.border },
  selected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  active: { color: theme.colors.olive },
  optionLabel: { color: theme.colors.muted, fontSize: 12 },
  error: { color: theme.colors.error, lineHeight: 23 },
});
