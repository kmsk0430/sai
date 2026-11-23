import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { OptionGroup, type Option } from '@/components/OptionGroup';
import type { AppTheme, ThemeMode } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

const modes: Option<ThemeMode>[] = [
  { value: 'system', label: '시스템', icon: 'monitor', accessibilityLabel: '시스템 모드' },
  { value: 'light', label: '라이트', icon: 'sun', accessibilityLabel: '라이트 모드' },
  { value: 'dark', label: '다크', icon: 'moon', accessibilityLabel: '다크 모드' },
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
    <OptionGroup label="화면 모드" options={modes} value={mode} disabled={saving} onChange={(value) => void select(value)} style={styles.options} />
    <AppText variant="caption" style={styles.description}>시스템을 고르면 기기의 화면 설정을 따라가요.</AppText>
    {saving && <ActivityIndicator accessibilityLabel="화면 모드 저장 중" color={theme.colors.olive} />}
    {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { gap: theme.spacing.sm, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.lg },
  title: { fontSize: 25, marginBottom: theme.spacing.sm },
  description: { color: theme.colors.muted, lineHeight: 23 },
  options: { marginVertical: theme.spacing.sm },
  error: { color: theme.colors.error, lineHeight: 23 },
});
