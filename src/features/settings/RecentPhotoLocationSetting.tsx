import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { requestCaptureLocationPermission } from '@/features/photos/captureLocation';
import { DEFAULT_RECENT_PHOTO_LOCATION, loadRecentPhotoLocation, saveRecentPhotoLocation, type RecentPhotoLocationMode } from '@/features/settings/repository';

const options: { value: RecentPhotoLocationMode; label: string }[] = [
  { value: 'ask', label: '물어보기' },
  { value: 'auto', label: '자동으로 남기기' },
  { value: 'off', label: '남기지 않기' },
];

export function RecentPhotoLocationSetting() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [mode, setMode] = useState<RecentPhotoLocationMode>(DEFAULT_RECENT_PHOTO_LOCATION);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [notice, setNotice] = useState('');
  // 작성 화면의 확인창에서 자동으로 바꾼 뒤 돌아와도 최신 값을 보여준다.
  useFocusEffect(useCallback(() => {
    let active = true;
    void loadRecentPhotoLocation().then((value) => { if (active) setMode(value); })
      .catch(() => { if (active) setNotice('설정을 읽지 못했어요.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  async function select(value: RecentPhotoLocationMode) {
    if (savingRef.current || value === mode) return;
    savingRef.current = true; setSaving(true); setNotice('');
    try {
      // 자동 모드는 사진을 넣을 때 권한창을 띄우지 않으므로 여기서 미리 확인한다.
      if (value === 'auto' && !await requestCaptureLocationPermission()) {
        setNotice('위치 권한이 없어 자동으로 남길 수 없어요. 권한은 휴대폰의 앱 설정에서 변경할 수 있어요.');
        return;
      }
      await saveRecentPhotoLocation(value);
      setMode(value);
    } catch { setNotice('설정을 저장하지 못했어요. 다시 시도해주세요.'); }
    finally { savingRef.current = false; setSaving(false); }
  }

  if (Platform.OS === 'web') return null;
  return <View style={styles.section}>
    <AppText style={styles.label}>방금 찍은 사진에 지금 위치 남기기</AppText>
    <AppText variant="caption" style={styles.description}>갤러리에서 고른 사진에 위치 정보가 없고 찍은 지 10분이 지나지 않았다면, 지금 계신 곳의 주소를 대신 남길 수 있어요. 더 오래된 사진에는 남기지 않아요.</AppText>
    <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="방금 찍은 사진에 지금 위치 남기기">
      {options.map((item) => <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={item.label}
        accessibilityState={{ checked: mode === item.value, disabled: loading || saving }} disabled={loading || saving} onPress={() => void select(item.value)}
        style={[styles.option, mode === item.value && styles.selected]}>
        <AppText style={[styles.optionLabel, mode === item.value && styles.active]}>{item.label}</AppText>
      </Pressable>)}
    </View>
    {(loading || saving) && <ActivityIndicator color={theme.colors.olive} accessibilityLabel="지금 위치 설정 처리 중" />}
    {!!notice && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.notice}>{notice}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.md, gap: theme.spacing.xs },
  label: { color: theme.colors.ink, fontSize: 16 },
  description: { color: theme.colors.muted },
  options: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  option: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: theme.radius.button, borderWidth: 1, borderColor: theme.colors.border },
  selected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  optionLabel: { color: theme.colors.muted, fontSize: 12, textAlign: 'center' },
  active: { color: theme.colors.olive },
  notice: { color: theme.colors.error, lineHeight: 23 },
});
