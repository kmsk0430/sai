import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { AppText } from '@/components/AppText';
import { StartupStatus } from '@/components/StartupStatus';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { isExternalFlowActive } from '@/features/lock/externalFlow';
import { LockScreen } from '@/features/lock/LockScreen';
import { shouldLock, type LockSettings } from '@/features/lock/pin';
import { clearLock, dismissOrphanedLock, loadLockState, savePin, updateLockSettings } from '@/features/lock/repository';
import { authenticateWithDeviceLock, deviceLockAvailable } from '@/features/lock/biometrics';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';

interface LockContextValue {
  /** 웹에는 안전한 저장소가 없어 제공하지 않는다. */
  supported: boolean;
  /** 꺼져 있으면 null. */
  settings: LockSettings | null;
  setPin: (pin: string) => Promise<void>;
  update: (changes: Partial<LockSettings>) => Promise<void>;
  disable: () => Promise<void>;
}
const LockContext = createContext<LockContextValue | null>(null);
const supported = Platform.OS === 'android' || Platform.OS === 'ios';
const SCREEN_CAPTURE_KEY = 'app-lock';

export function LockProvider({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const [status, setStatus] = useState<'loading' | 'failed' | 'orphaned' | 'ready'>(supported ? 'loading' : 'ready');
  const [recoveryError, setRecoveryError] = useState('');
  const recovering = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [settings, setSettings] = useState<LockSettings | null>(null);
  const [locked, setLocked] = useState(false);
  // 앱을 켠 직후에는 풀기 전까지 화면을 아예 그리지 않는다. 그 뒤로는 작성 중인 내용을 지키려고 위에 덮기만 한다.
  const [started, setStarted] = useState(!supported);
  const [notice, setNotice] = useState('');
  const leftAt = useRef<{ at: number; external: boolean } | null>(null);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void loadLockState().then((state) => {
      if (!active) return;
      if (state.status === 'orphaned') { setStatus('orphaned'); return; }
      const value = state.status === 'on' ? state.settings : null;
      setSettings(value); setLocked(!!value); setStarted(!value); setStatus('ready');
    }).catch(() => { if (active) setStatus('failed'); });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!settings) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        leftAt.current ??= { at: Date.now(), external: isExternalFlowActive() };
        // 바로 잠그는 설정은 떠나는 순간 덮어, 돌아왔을 때 내용이 잠깐 비치지 않게 한다.
        if (shouldLock(0, settings.timeout, leftAt.current.external)) setLocked(true);
      } else if (state === 'active') {
        const left = leftAt.current;
        leftAt.current = null;
        if (left && shouldLock(Date.now() - left.at, settings.timeout, left.external)) setLocked(true);
      }
    });
    return () => subscription.remove();
  }, [settings]);

  // Android에서는 최근 앱 화면의 미리보기를 가리면서 화면 캡처도 함께 막힌다.
  const hideContent = settings?.hideContent === true;
  useEffect(() => {
    if (!supported || !hideContent) return;
    void ScreenCapture.preventScreenCaptureAsync(SCREEN_CAPTURE_KEY).catch(() => {});
    if (Platform.OS === 'ios') void ScreenCapture.enableAppSwitcherProtectionAsync().catch(() => {});
    return () => {
      void ScreenCapture.allowScreenCaptureAsync(SCREEN_CAPTURE_KEY).catch(() => {});
      if (Platform.OS === 'ios') void ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => {});
    };
  }, [hideContent]);

  function unlock() { setLocked(false); setStarted(true); }

  // 앱을 지웠다 다시 설치해 비밀번호만 사라진 경우, 휴대폰 잠금으로 본인 확인을 한 뒤에만 기록을 연다.
  async function recover() {
    if (recovering.current) return;
    recovering.current = true; setRecoveryError('');
    try {
      // 휴대폰에 화면 잠금이 없으면 확인할 수단이 없어 그대로 연다.
      if (await deviceLockAvailable() && !await authenticateWithDeviceLock()) { setRecoveryError('본인 확인을 마치지 못했어요. 다시 시도해주세요.'); return; }
      await dismissOrphanedLock();
      setSettings(null); unlock(); setStatus('ready');
      setNotice('앱 잠금이 꺼져 있어요. 설정 → 앱 설정 → 앱 잠금에서 다시 켤 수 있어요.');
    } catch { setRecoveryError('잠금 정보를 정리하지 못했어요. 다시 시도해주세요.'); }
    finally { recovering.current = false; }
  }

  const value: LockContextValue = {
    supported, settings,
    async setPin(pin) { setSettings(await savePin(pin)); },
    async update(changes) { setSettings(await updateLockSettings(changes)); },
    async disable() { await clearLock(); setSettings(null); },
  };

  if (status === 'orphaned') return <Screen style={styles.recovery}>
    <AppText variant="title" accessibilityRole="header" style={styles.recoveryTitle}>본인 확인이 필요해요</AppText>
    <AppText style={styles.recoveryText}>앱을 다시 설치하면서 앱 잠금의 비밀번호가 사라졌어요. 지문이나 휴대폰 화면 잠금으로 확인하면 기록을 열 수 있어요.</AppText>
    {!!recoveryError && <AppText accessibilityRole="alert" variant="caption" style={styles.recoveryError}>{recoveryError}</AppText>}
    <Button label="본인 확인하기" onPress={() => void recover()} style={styles.recoveryButton} />
  </Screen>;

  if (status !== 'ready') return <StartupStatus failed={status === 'failed'} message="앱 잠금 설정을 읽지 못했어요. 다시 시도해주세요."
    loadingLabel="앱 잠금 확인 중" onRetry={() => { setStatus('loading'); setAttempt((count) => count + 1); }} />;

  const lockScreen = <LockScreen biometrics={settings?.biometrics === true} onUnlock={unlock}
    onReset={() => { setSettings(null); unlock(); setNotice('앱 잠금을 껐어요. 설정 → 앱 설정 → 앱 잠금에서 다시 켤 수 있어요.'); }} />;
  return <LockContext.Provider value={value}>
    {started ? children : lockScreen}
    {started && locked && <Modal animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => BackHandler.exitApp()}>{lockScreen}</Modal>}
    {!!notice && !locked && <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setNotice('')}>
      <Pressable accessibilityRole="button" accessibilityLabel="안내 닫기" style={styles.noticeBackdrop} onPress={() => setNotice('')}>
        <View style={styles.notice}><AppText style={styles.noticeText}>{notice}</AppText></View>
      </Pressable>
    </Modal>}
  </LockContext.Provider>;
}

export function useLock() {
  const context = useContext(LockContext);
  if (!context) throw new Error('LockProvider 안에서 사용해야 합니다.');
  return context;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  recovery: { justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md },
  recoveryTitle: { fontSize: 25, color: theme.colors.ink },
  recoveryText: { color: theme.colors.muted, lineHeight: 25 },
  recoveryError: { color: theme.colors.error, lineHeight: 23 },
  recoveryButton: { alignSelf: 'stretch', marginTop: theme.spacing.md },
  noticeBackdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)', alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg },
  notice: { width: '100%', maxWidth: 400, backgroundColor: theme.colors.paper, borderRadius: theme.radius.round, borderWidth: 1, borderColor: theme.colors.border, padding: theme.spacing.lg },
  noticeText: { color: theme.colors.ink, lineHeight: 25, textAlign: 'center' },
});
