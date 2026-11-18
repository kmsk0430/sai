import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { DEFAULT_TYPOGRAPHY, typographyOrder, typographyPresets, type TypographyId } from '@/constants/typography';
import { useTypography } from '@/features/settings/TypographyProvider';
import { SettingsHeader } from '@/features/settings/SettingsHeader';
import { CaptureLocationSetting } from '@/features/settings/CaptureLocationSetting';
import { AppearanceSetting } from '@/features/settings/AppearanceSetting';
import { PlaceMemorySetting } from '@/features/memories/PlaceMemorySetting';

export default function SettingsScreen() {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const { selected, saving, selectTypography } = useTypography();
  const [error, setError] = useState('');

  async function select(value: TypographyId) {
    setError('');
    try {
      await selectTypography(value);
    } catch {
      setError('글꼴을 저장하지 못했어요. 다시 선택해주세요.');
    }
  }

  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <SettingsHeader title="설정" />
      <AppearanceSetting />
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/settings/backup')} style={styles.backup}>
        <AppText variant="title" style={styles.backupTitle}>기록 백업과 복원  ›</AppText>
        <AppText variant="caption">사진과 글을 파일로 안전하게 보관해요.</AppText>
      </Pressable>
      <CaptureLocationSetting />
      <PlaceMemorySetting />
      <AppText variant="title" style={styles.heading}>나에게 편한 글씨</AppText>
      <AppText variant="caption" style={styles.description}>기록을 읽고 쓰는 글꼴을 골라보세요.{ '\n' }선택한 글꼴은 모든 화면에 적용돼요.</AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel="글꼴 선택" style={styles.options}>
        {typographyOrder.map((id) => {
          const preset = typographyPresets[id];
          const checked = selected === id;
          return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={`${preset.label}. ${preset.name}${id === DEFAULT_TYPOGRAPHY ? ', 기본 글꼴' : ''}`}
            accessibilityState={{ checked, disabled: saving }} disabled={saving} onPress={() => void select(id)}
            style={[styles.option, checked && styles.selected]}>
            <View style={styles.optionHeader}>
              <AppText style={styles.optionName}>{preset.label} · {preset.name}{id === DEFAULT_TYPOGRAPHY ? '  기본' : ''}</AppText>
              <View style={[styles.radio, checked && styles.radioChecked]}>{checked && <View style={styles.radioDot} />}</View>
            </View>
            <AppText variant="title" style={[styles.sample, { fontFamily: preset.fonts.heading }]}>평범한 날도,{ '\n' }남겨 두고 싶은 하루.</AppText>
            <View style={styles.specimenRow}>
              <AppText style={{ fontFamily: preset.fonts.reading }}>가나다라마바사</AppText>
              <AppText style={{ fontFamily: preset.fonts.latin }}>Aa Bb Cc · 0123456789</AppText>
            </View>
            <AppText variant="caption">{preset.description}</AppText>
            <AppText variant="caption" style={styles.families}>{preset.families}</AppText>
          </Pressable>;
        })}
      </View>
      {saving && <ActivityIndicator accessibilityLabel="글꼴 저장 중" color={theme.colors.olive} style={styles.progress} />}
      {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
      <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.current}>현재 글꼴 · {typographyPresets[selected].label} {typographyPresets[selected].name}</AppText>
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/settings/font-licenses')} style={styles.license}>
        <AppText variant="caption">사용한 폰트와 라이선스  ›</AppText>
      </Pressable>
    </ScrollView>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.xl },
  heading: { fontSize: 25, marginTop: 18, marginBottom: 12 },
  backup: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.lg, gap: theme.spacing.sm },
  backupTitle: { fontSize: 25 },
  description: { color: theme.colors.muted, lineHeight: 22, marginBottom: theme.spacing.lg },
  options: { gap: theme.spacing.md },
  option: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.button, padding: theme.spacing.md },
  selected: { borderColor: theme.colors.olive, backgroundColor: theme.colors.selection },
  optionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  optionName: { color: theme.colors.olive },
  radio: { width: 20, height: 20, borderWidth: 1, borderColor: theme.colors.muted, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  radioChecked: { borderColor: theme.colors.olive },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.olive },
  sample: { fontSize: 21, lineHeight: 34, marginVertical: theme.spacing.md },
  specimenRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: theme.spacing.sm },
  families: { fontSize: 12 },
  progress: { marginTop: theme.spacing.md },
  error: { color: theme.colors.error, marginTop: theme.spacing.md },
  current: { color: theme.colors.olive, marginTop: theme.spacing.lg },
  license: { minHeight: 44, justifyContent: 'center', marginTop: theme.spacing.sm },
});
