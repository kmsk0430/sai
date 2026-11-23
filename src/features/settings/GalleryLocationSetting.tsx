import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import { useDialog } from '@/components/DialogProvider';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { SettingSwitch } from '@/features/settings/SettingSwitch';
import { getGalleryAccess, loadGalleryLocationState, openPhoneSettings, requestGalleryAccess, setGalleryLocationEnabled, supportsGalleryLocation, type GalleryAccess } from '@/features/photos/galleryLocation';

export function GalleryLocationSetting() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const showDialog = useDialog();
  const [enabled, setEnabled] = useState(false);
  const [access, setAccess] = useState<GalleryAccess>('none');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    if (!supportsGalleryLocation) return () => {};
    let active = true;
    void loadGalleryLocationState().then((state) => { if (active) { setEnabled(state.enabled); setAccess(state.access); } })
      .catch(() => { if (active) setError('사진 위치 설정을 읽지 못했어요.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useFocusEffect(refresh);
  // 휴대폰 설정에서 권한을 바꾸고 돌아오면 화면 이동 없이도 상태를 다시 읽는다.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active' && !savingRef.current) refresh(); });
    return () => subscription.remove();
  }, [refresh]);

  async function run(operation: () => Promise<void>) {
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true); setError('');
    try { await operation(); }
    catch {
      setError('설정을 저장하지 못했어요. 다시 시도해주세요.');
      refresh();
    } finally { savingRef.current = false; setSaving(false); }
  }

  async function openSettings() {
    try { await openPhoneSettings(); }
    catch { setError('휴대폰 설정을 열지 못했어요. 설정 앱에서 사이의 권한을 변경해주세요.'); }
  }

  // 휴대폰 설정으로 넘어가기 전에 거기서 무엇을 골라야 하는지 먼저 알려준다.
  function explainSettings() {
    showDialog('사진 접근을 모두 허용으로 바꿔주세요', '휴대폰 설정이 열리면 권한 → 사진 및 동영상 → 항상 모두 허용을 골라주세요. 돌아오면 바로 켜져요.', [
      { text: '휴대폰 설정 열기', onPress: () => void run(async () => { setAccess(await setGalleryLocationEnabled(true)); setEnabled(true); await openSettings(); }) },
      { text: '나중에 하기', style: 'cancel' },
    ]);
  }

  function explainPermission() {
    showDialog('사진 접근 권한이 필요해요', '다음 창에서 모두 허용을 골라주세요. 일부만 허용하면 고른 사진의 위치를 읽을 수 없어요.', [
      { text: '계속', onPress: () => void run(async () => {
        await setGalleryLocationEnabled(true); setEnabled(true);
        const result = await requestGalleryAccess();
        setAccess(result.access);
        // 권한창이 더는 뜨지 않는 상태였다면 이어서 휴대폰 설정을 안내한다.
        if (result.blocked) explainSettings();
      }) },
      { text: '나중에 하기', style: 'cancel' },
    ]);
  }

  // 다른 앱의 설정은 사이가 대신 켤 수 없어 방법만 알려준다. 메뉴 이름은 제조사마다 조금씩 다르다.
  function explainCameraTag() {
    showDialog('카메라에서 위치 태그 켜기', '1. 휴대폰의 카메라 앱을 열어요.\n2. 카메라 설정(톱니바퀴)으로 들어가요.\n3. 위치 태그를 켜요. 기종에 따라 위치 저장이나 위치 정보로 표시돼요.\n\n켠 뒤에 찍은 사진부터 위치가 남아요. 다른 카메라 앱을 쓴다면 그 앱에서도 따로 켜야 해요.');
  }

  function change(value: boolean) {
    void run(async () => {
      if (!value) { setAccess(await setGalleryLocationEnabled(false)); setEnabled(false); return; }
      const current = await getGalleryAccess();
      setAccess(current);
      if (current === 'all') { await setGalleryLocationEnabled(true); setEnabled(true); }
      // 일부 허용 상태에서 다시 요청하면 시스템의 사진 고르기 창만 뜨므로 설정으로 안내한다.
      else if (current === 'limited') explainSettings();
      else explainPermission();
    });
  }

  if (!supportsGalleryLocation) return null;
  const active = enabled && access === 'all';
  const blocked = enabled && access !== 'all';
  return <View style={styles.section}>
    <SettingSwitch label="갤러리 사진 위치 읽기" description="갤러리에서 고른 사진에 촬영 위치가 있으면 주소를 함께 남겨요. 사진 접근을 모두 허용해야 하며, 사이는 고른 사진의 위치만 읽고 다른 사진은 열지 않아요."
      value={active} busy={loading || saving} onValueChange={change} />
    <Pressable accessibilityRole="button" onPress={explainCameraTag} style={styles.guide}>
      <AppText variant="caption" style={styles.guideLabel}>사진에 위치가 안 남는다면 · 카메라 위치 태그 켜는 방법</AppText>
    </Pressable>
    {(loading || saving) && <ActivityIndicator color={theme.colors.olive} accessibilityLabel="사진 위치 설정 처리 중" />}
    {blocked && <>
      <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.notice}>{access === 'limited'
        ? '지금은 일부 사진만 허용돼 있어요. 휴대폰 설정의 권한 → 사진 및 동영상에서 모두 허용으로 바꿔주세요.'
        : '사진 접근 권한이 없어 아직 켜지지 않았어요. 휴대폰 설정의 권한 → 사진 및 동영상에서 모두 허용으로 바꿔주세요.'}</AppText>
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => void openSettings()} style={styles.button}>
        <AppText style={styles.buttonLabel}>휴대폰 설정 열기</AppText>
      </Pressable>
    </>}
    {!!error && <AppText accessibilityRole="alert" variant="caption" style={styles.notice}>{error}</AppText>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.md, gap: theme.spacing.xs },
  notice: { color: theme.colors.error, lineHeight: 23 },
  guide: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  guideLabel: { color: theme.colors.olive, textDecorationLine: 'underline' },
  button: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.actionBorder, borderRadius: theme.radius.button, paddingHorizontal: theme.spacing.md, marginTop: theme.spacing.xs },
  buttonLabel: { color: theme.colors.olive, fontSize: 13 },
});
