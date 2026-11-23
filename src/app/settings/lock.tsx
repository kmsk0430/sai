import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { OptionGroup, type Option } from '@/components/OptionGroup';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { authenticateWithBiometrics, biometricsAvailable, deviceLockAvailable } from '@/features/lock/biometrics';
import { useLock } from '@/features/lock/LockProvider';
import { PinPad } from '@/features/lock/PinPad';
import { lockTimeoutLabel, lockTimeouts, PIN_LENGTH, type LockSettings, type LockTimeout } from '@/features/lock/pin';
import { verifyPin } from '@/features/lock/repository';
import { SettingsLayout } from '@/features/settings/SettingsLayout';
import { SettingSwitch } from '@/features/settings/SettingSwitch';

/** 현재 비밀번호 확인 → 새 비밀번호 → 한 번 더 입력 순서로 진행한다. */
type Step = { kind: 'verify'; then: 'change' | 'disable' } | { kind: 'new' } | { kind: 'confirm'; first: string };
const timeoutOptions: Option<LockTimeout>[] = lockTimeouts.map((timeout) => ({ value: timeout, label: lockTimeoutLabel(timeout) }));
const stepTitles = { verify: '지금 쓰는 비밀번호를 입력해주세요', new: '새 비밀번호 4자리를 입력해주세요', confirm: '한 번 더 입력해주세요' };

export default function LockSettingsScreen() {
  const styles = useThemedStyles(createStyles);
  const { supported, settings, setPin, update, disable } = useLock();
  const [step, setStep] = useState<Step | null>(null);
  const [pin, setPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState('');
  const [canUseBiometrics, setCanUseBiometrics] = useState(false);
  const [hasDeviceLock, setHasDeviceLock] = useState(true);
  // 휴대폰 설정에서 지문이나 화면 잠금을 바꾸고 돌아온 경우를 반영한다.
  useFocusEffect(useCallback(() => {
    let active = true;
    void Promise.all([biometricsAvailable(), deviceLockAvailable()]).then(([biometrics, deviceLock]) => {
      if (active) { setCanUseBiometrics(biometrics); setHasDeviceLock(deviceLock); }
    });
    return () => { active = false; };
  }, []));

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try { await operation(); }
    catch { setMessage('설정을 저장하지 못했어요. 다시 시도해주세요.'); }
    finally { busyRef.current = false; setBusy(false); }
  }

  function start(next: Step) { setStep(next); setPinInput(''); setMessage(''); }
  function finish(text: string) { setStep(null); setPinInput(''); setMessage(text); }

  function enter(value: string) {
    setPinInput(value);
    if (value.length < PIN_LENGTH || !step) { setMessage(''); return; }
    void run(async () => {
      if (step.kind === 'new') { start({ kind: 'confirm', first: value }); return; }
      if (step.kind === 'confirm') {
        if (value !== step.first) { start({ kind: 'new' }); setMessage('두 번 입력한 비밀번호가 달라요. 처음부터 다시 입력해주세요.'); return; }
        const changing = !!settings;
        await setPin(value);
        finish(changing ? '비밀번호를 바꿨어요.' : '앱 잠금을 켰어요.');
        return;
      }
      const result = await verifyPin(value);
      if (!result.ok) {
        setPinInput('');
        setMessage(result.waitMs > 0 ? `여러 번 틀렸어요. ${Math.ceil(result.waitMs / 1000)}초 뒤에 다시 입력해주세요.`
          : `비밀번호가 맞지 않아요. ${result.attemptsLeft}번 더 틀리면 잠시 기다려야 해요.`);
        return;
      }
      if (step.then === 'change') start({ kind: 'new' });
      else { await disable(); finish('앱 잠금을 껐어요.'); }
    });
  }

  function change(changes: Partial<LockSettings>) {
    setMessage('');
    void run(async () => {
      // 켜기 전에 한 번 인증해 이 기기에서 실제로 동작하는지 확인한다.
      if (changes.biometrics && !await authenticateWithBiometrics()) { setMessage('생체 인증을 확인하지 못해 켜지 않았어요.'); return; }
      await update(changes);
    });
  }

  return <SettingsLayout title="앱 잠금" fill>
    {!supported ? <AppText style={styles.description}>앱 잠금은 Android·iOS 앱에서 사용할 수 있어요.</AppText>
      : step ? <View style={styles.entry}>
        <AppText accessibilityRole="header" style={styles.entryTitle}>{stepTitles[step.kind]}</AppText>
        <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.notice}>{message}</AppText>
        <PinPad value={pin} disabled={busy} onChange={enter} />
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => finish('')} style={styles.cancel}>
          <AppText style={styles.cancelLabel}>취소</AppText>
        </Pressable>
      </View> : <>
        <AppText variant="title" style={styles.title}>나만 여는 기록</AppText>
        <AppText style={styles.description}>사이를 열 때 숫자 4자리 비밀번호를 물어요. 잠금은 화면을 가리는 기능이며, 내보낸 백업 파일은 잠기지 않아요.</AppText>
        {!!message && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.notice}>{message}</AppText>}
        {!settings ? <>
          <View style={styles.warning}>
            <AppText style={styles.warningText}>{hasDeviceLock
              ? '비밀번호를 잊으면 지문이나 휴대폰 화면 잠금으로 본인 확인을 한 뒤 다시 정할 수 있어요.'
              : '지금 휴대폰에 화면 잠금이 없어요. 이 상태에서 비밀번호를 잊으면 되찾을 수 없으니, 휴대폰 화면 잠금을 먼저 만들어 두는 것을 권해요.'}</AppText>
          </View>
          <Button label="앱 잠금 켜기" onPress={() => start({ kind: 'new' })} />
        </> : <>
          <View style={styles.section}>
            <AppText style={styles.label}>잠그는 때</AppText>
            <AppText variant="caption" style={styles.description}>다른 앱으로 나간 뒤 얼마 만에 잠글지 골라요. 앱을 새로 켤 때는 항상 잠겨 있어요.</AppText>
            <OptionGroup label="잠그는 때" options={timeoutOptions} value={settings.timeout} disabled={busy} onChange={(timeout) => change({ timeout })} style={styles.options} />
          </View>
          {canUseBiometrics && <View style={styles.section}>
            <SettingSwitch label="생체 인증으로 열기" description="휴대폰에 등록한 지문이나 얼굴로 열어요. 비밀번호로도 언제든 열 수 있어요."
              value={settings.biometrics} busy={busy} onValueChange={(value) => change({ biometrics: value })} />
          </View>}
          <View style={styles.section}>
            <SettingSwitch label="최근 앱 화면에서 내용 가리기" description="최근에 쓴 앱 목록에 기록이 보이지 않게 해요. 켜 두면 사이 화면을 캡처할 수 없어요."
              value={settings.hideContent} busy={busy} onValueChange={(value) => change({ hideContent: value })} />
          </View>
          <Button variant="secondary" label="비밀번호 바꾸기" disabled={busy} onPress={() => start({ kind: 'verify', then: 'change' })} style={styles.action} />
          <Button variant="secondary" label="앱 잠금 끄기" disabled={busy} onPress={() => start({ kind: 'verify', then: 'disable' })} style={styles.action} />
        </>}
      </>}
  </SettingsLayout>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  title: { fontSize: 25, marginBottom: theme.spacing.md },
  description: { color: theme.colors.muted, lineHeight: 23 },
  notice: { color: theme.colors.error, lineHeight: 23, minHeight: 23, textAlign: 'center', marginVertical: theme.spacing.sm },
  warning: { backgroundColor: theme.colors.selection, borderRadius: theme.radius.button, padding: theme.spacing.md, marginVertical: theme.spacing.lg },
  warningText: { color: theme.colors.olive, lineHeight: 24 },
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.md, gap: theme.spacing.xs },
  label: { fontSize: 16, color: theme.colors.ink },
  options: { marginTop: theme.spacing.sm },
  action: { marginTop: theme.spacing.md },
  entry: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md },
  entryTitle: { fontSize: 17, color: theme.colors.ink, textAlign: 'center' },
  cancel: { minHeight: 48, justifyContent: 'center', paddingHorizontal: theme.spacing.lg },
  cancelLabel: { color: theme.colors.muted },
});
