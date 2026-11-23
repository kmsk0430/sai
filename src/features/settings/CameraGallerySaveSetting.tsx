import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { supportsGallerySave } from '@/features/photos/gallerySave';
import { loadCameraGallerySave, saveCameraGallerySave } from '@/features/settings/repository';
import { SettingSwitch } from '@/features/settings/SettingSwitch';

export function CameraGallerySaveSetting() {
  const styles = useThemedStyles(createStyles);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [notice, setNotice] = useState('');
  useFocusEffect(useCallback(() => {
    if (!supportsGallerySave) return;
    let active = true;
    void loadCameraGallerySave().then((value) => { if (active) setEnabled(value); })
      .catch(() => { if (active) setNotice('설정을 읽지 못했어요.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  async function change(value: boolean) {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setNotice('');
    try { await saveCameraGallerySave(value); setEnabled(value); }
    catch { setNotice('설정을 저장하지 못했어요. 다시 시도해주세요.'); }
    finally { savingRef.current = false; setSaving(false); }
  }

  if (!supportsGallerySave) return null;
  return <View style={styles.section}>
    <SettingSwitch label="촬영한 사진을 갤러리에도 저장" description="사이에서 찍은 사진을 휴대폰 갤러리의 '사이' 앨범에도 남겨요. 촬영 위치를 함께 남기는 경우 사진 파일에도 위치가 들어가요. 기록을 저장하지 않아도 찍은 사진은 갤러리에 남아요."
      value={enabled} busy={loading || saving} onValueChange={(value) => void change(value)} />
    {!!notice && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.notice}>{notice}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.md, gap: theme.spacing.xs },
  notice: { color: theme.colors.error, lineHeight: 23 },
});
