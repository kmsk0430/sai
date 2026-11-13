import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { completeOnboarding, hasCompletedOnboarding } from '@/features/onboarding/repository';

interface OnboardingContextValue { completed: boolean; finish: (enableLocation: boolean) => Promise<void> }
const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [completed, setCompleted] = useState<boolean>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const finishing = useRef(false);

  useEffect(() => {
    let active = true;
    void hasCompletedOnboarding().then((value) => { if (active) setCompleted(value); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  async function finish(enableLocation: boolean) {
    if (finishing.current) return;
    finishing.current = true;
    try {
      await completeOnboarding(enableLocation);
      setCompleted(true);
    } finally { finishing.current = false; }
  }

  if (completed === undefined) return <View style={styles.startup}>
    {failed ? <>
      <AppText accessibilityRole="alert" style={styles.message}>처음 실행 설정을 읽지 못했어요. 다시 시도해주세요.</AppText>
      <Pressable accessibilityRole="button" style={styles.retry} onPress={() => { setFailed(false); setAttempt((value) => value + 1); }}>
        <AppText style={styles.message}>다시 시도</AppText>
      </Pressable>
    </> : <ActivityIndicator accessibilityLabel="처음 실행 설정 확인 중" color={theme.colors.olive} />}
  </View>;

  return <OnboardingContext.Provider value={{ completed, finish }}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) throw new Error('OnboardingProvider 안에서 사용해야 합니다.');
  return context;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  startup: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md },
  message: { color: theme.colors.olive, textAlign: 'center', lineHeight: 24 },
  retry: { padding: theme.spacing.md, minHeight: 48 },
});
