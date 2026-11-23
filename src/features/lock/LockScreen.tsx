import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import { DialogOverlay } from '@/components/DialogProvider';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { authenticateWithBiometrics, authenticateWithDeviceLock, deviceLockAvailable } from '@/features/lock/biometrics';
import { PinPad } from '@/features/lock/PinPad';
import { PIN_LENGTH } from '@/features/lock/pin';
import { clearLock, pinWaitMs, verifyPin } from '@/features/lock/repository';

export function LockScreen({ biometrics, onUnlock, onReset }: {
  biometrics: boolean; onUnlock: () => void;
  /** 휴대폰 잠금으로 본인 확인을 마쳐 앱 잠금을 껐을 때. */
  onReset: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  const [message, setMessage] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [forgot, setForgot] = useState<'closed' | 'device' | 'none'>('closed');
  const waitSeconds = Math.ceil(Math.max(0, waitUntil - now) / 1000);

  // 이전 실행에서 걸린 대기 시간을 이어받는다.
  useEffect(() => {
    let active = true;
    void pinWaitMs().then((wait) => { if (active && wait > 0) { setNow(Date.now()); setWaitUntil(Date.now() + wait); } }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [waitUntil]);

  const unlockWithBiometrics = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try { if (await authenticateWithBiometrics()) onUnlock(); }
    finally { busy.current = false; }
  }, [onUnlock]);

  // 잠금 화면이 보이는 순간 한 번만 생체 인증을 띄운다. 배경에서 잠긴 경우에는 돌아왔을 때 띄운다.
  const prompted = useRef(false);
  useEffect(() => {
    if (!biometrics) return;
    const prompt = () => {
      if (prompted.current || AppState.currentState !== 'active') return;
      prompted.current = true;
      void unlockWithBiometrics();
    };
    prompt();
    const subscription = AppState.addEventListener('change', prompt);
    return () => subscription.remove();
  }, [biometrics, unlockWithBiometrics]);

  async function enter(next: string) {
    if (busy.current || waitSeconds > 0) return;
    setPin(next);
    setMessage('');
    if (next.length < PIN_LENGTH) return;
    busy.current = true; setChecking(true);
    try {
      const result = await verifyPin(next);
      if (result.ok) { onUnlock(); return; }
      setPin('');
      if (result.waitMs > 0) { setNow(Date.now()); setWaitUntil(Date.now() + result.waitMs); }
      else setMessage(`비밀번호가 맞지 않아요. ${result.attemptsLeft}번 더 틀리면 잠시 기다려야 해요.`);
    } catch {
      setPin('');
      setMessage('비밀번호를 확인하지 못했어요. 다시 입력해주세요.');
    } finally { busy.current = false; setChecking(false); }
  }

  async function openForgot() {
    setForgot(await deviceLockAvailable() ? 'device' : 'none');
  }

  async function resetWithDeviceLock() {
    setForgot('closed');
    if (busy.current) return;
    busy.current = true;
    try {
      if (!await authenticateWithDeviceLock()) { setMessage('본인 확인을 마치지 못했어요.'); return; }
      await clearLock();
      onReset();
    } catch { setMessage('앱 잠금을 끄지 못했어요. 다시 시도해주세요.'); }
    finally { busy.current = false; }
  }

  return <Screen style={styles.screen}>
    <View style={styles.header}>
      <AppText variant="brand" style={styles.brand}>사이<AppText style={styles.dot}>.</AppText></AppText>
      <AppText accessibilityRole="header" style={styles.title}>비밀번호를 입력해주세요</AppText>
      <View style={styles.status}>
        {checking ? <ActivityIndicator color={theme.colors.olive} accessibilityLabel="비밀번호 확인 중" />
          : <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.message}>
            {waitSeconds > 0 ? `여러 번 틀렸어요. ${waitSeconds}초 뒤에 다시 입력할 수 있어요.` : message}</AppText>}
      </View>
    </View>
    <PinPad value={pin} disabled={checking || waitSeconds > 0} onChange={(value) => void enter(value)}
      onBiometrics={biometrics ? () => void unlockWithBiometrics() : undefined} />
    <Pressable accessibilityRole="button" onPress={() => void openForgot()} style={styles.forgot}>
      <AppText variant="caption" style={styles.forgotLabel}>비밀번호를 잊었어요</AppText>
    </Pressable>
    {/* 다른 확인창이 열린 채 잠겨도 보이도록 공용 확인창 대신 잠금 화면 안에 직접 그린다. */}
    {forgot === 'device' && <DialogOverlay inline title="휴대폰 잠금으로 확인할까요?"
      message="지문이나 휴대폰 화면 잠금으로 본인 확인을 하면 앱 잠금이 꺼져요. 기록은 그대로 남고, 설정에서 새 비밀번호로 다시 켤 수 있어요."
      actions={[{ text: '본인 확인하기', onPress: () => void resetWithDeviceLock() }, { text: '취소', style: 'cancel', onPress: () => setForgot('closed') }]}
      onSelect={(action) => action.onPress?.()} />}
    {forgot === 'none' && <DialogOverlay inline title="비밀번호를 되찾을 수 없어요"
      message="휴대폰에 화면 잠금이 없어 본인 확인을 할 수 없어요. 휴대폰 설정에서 화면 잠금을 만든 뒤 다시 시도해주세요."
      actions={[{ text: '확인', onPress: () => setForgot('closed') }]} onSelect={(action) => action.onPress?.()} />}
  </Screen>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { alignItems: 'center', justifyContent: 'space-evenly', padding: theme.spacing.lg },
  header: { alignItems: 'center', gap: theme.spacing.md },
  brand: { color: theme.colors.ink },
  dot: { color: theme.colors.brandAccent },
  title: { fontSize: 17, color: theme.colors.ink },
  status: { minHeight: 46, justifyContent: 'center' },
  message: { color: theme.colors.error, textAlign: 'center', lineHeight: 22 },
  forgot: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.md },
  forgotLabel: { color: theme.colors.muted, textDecorationLine: 'underline' },
});
