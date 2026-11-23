import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { loadCaptureLocation } from '@/features/settings/repository';
import { SettingSwitch } from '@/features/settings/SettingSwitch';
import { configureCaptureLocation } from '@/features/photos/captureLocation';

export function CaptureLocationSetting() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [notice, setNotice] = useState('');
  useFocusEffect(useCallback(() => {
    let active = true;
    void loadCaptureLocation().then((value) => { if (active) setEnabled(value === true); })
      .catch(() => { if (active) setNotice('위치 저장 설정을 읽지 못했어요.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  async function change(value: boolean) {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setNotice('');
    try {
      const granted = await configureCaptureLocation(value);
      setEnabled(granted);
      if (value && !granted) setNotice('위치 권한이 없어 켜지지 않았어요. 사진은 위치 없이 촬영할 수 있어요. 권한은 휴대폰의 앱 설정에서 변경할 수 있어요.');
    } catch { setNotice('설정을 저장하지 못했어요. 다시 시도해주세요.'); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return <View style={styles.section}>
    <SettingSwitch label="촬영 위치 함께 남기기" description="사이에서 사진을 찍을 때 촬영 위치를 함께 보관해요. 처음 실행할 때 선택하고 여기서 언제든 바꿀 수 있어요."
      value={enabled} busy={loading || saving} onValueChange={(value) => void change(value)} />
    {(loading || saving) && <ActivityIndicator color={theme.colors.olive} accessibilityLabel="촬영 위치 설정 처리 중" />}
    {!!notice && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.notice}>{notice}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.md, gap: theme.spacing.xs },
  notice: { color: theme.colors.error, lineHeight: 23 },
});
