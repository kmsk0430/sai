import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { configurePlaceMemories, refreshMemoryRegions, supportsPlaceMemories } from '@/features/memories/geofencing';
import { loadMemoriesEnabled } from '@/features/memories/repository';

export function PlaceMemorySetting() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [count, setCount] = useState(0);
  const [notice, setNotice] = useState('');
  const changing = useRef(false);

  useFocusEffect(useCallback(() => {
    if (!supportsPlaceMemories) return;
    let active = true;
    setBusy(true);
    void (async () => {
      try {
        const saved = await loadMemoriesEnabled();
        if (active) setEnabled(saved);
        const registered = saved ? await refreshMemoryRegions() : 0;
        if (active) {
          setCount(registered);
          setNotice(saved && !registered ? '등록된 권역이 없어요. 사진 좌표와 위치·알림 권한을 확인해주세요.' : '');
        }
      } catch {
        if (active) setNotice('회고 알림 상태를 확인하지 못했어요.');
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, []));

  async function change(value: boolean) {
    if (changing.current) return;
    changing.current = true;
    setBusy(true);
    setNotice('');
    try {
      const result = await configurePlaceMemories(value);
      setEnabled(result.enabled);
      setCount(result.count);
      if (value && !result.enabled) {
        setNotice('휴대폰 설정에서 백그라운드 위치와 알림을 허용한 뒤 다시 켜주세요.');
      } else if (value && !result.count) {
        setNotice('사진 좌표가 있는 24시간 이상 지난 기록이 아직 없어요.');
      }
    } catch {
      const saved = await loadMemoriesEnabled().catch(() => enabled);
      setEnabled(saved);
      setNotice('설정을 변경하는 중 문제가 생겼어요. 다시 시도해주세요.');
    } finally {
      changing.current = false;
      setBusy(false);
    }
  }

  if (!supportsPlaceMemories) return null;
  return <View style={styles.section}>
    <View style={styles.row}>
      <AppText variant="title" style={styles.label}>장소 회고 알림</AppText>
      <Switch accessibilityLabel="장소 회고 알림" disabled={busy} value={enabled}
        onValueChange={(value) => void change(value)}
        trackColor={{ false: theme.colors.border, true: theme.colors.switchTrackOn }}
        thumbColor={enabled ? theme.colors.olive : theme.colors.switchThumbOff}
        ios_backgroundColor={theme.colors.border} />
    </View>
    <AppText variant="caption" style={styles.description}>
      테스트 중 · 24시간 이상 지난 기록의 사진을 찍은 곳 근처에 다시 가면 월 최대 한 번 알려줘요. 앱을 사용하지 않을 때도 등록된 장소의 진입을 감지해요.
    </AppText>
    {enabled && <AppText variant="caption" style={styles.description}>등록된 권역 {count}곳</AppText>}
    {!!notice && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.description}>{notice}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.lg, gap: theme.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md },
  label: { flex: 1, color: theme.colors.ink, fontSize: 25 },
  description: { color: theme.colors.muted, lineHeight: 23 },
});
