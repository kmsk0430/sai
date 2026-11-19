import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { loadAsync } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { DEFAULT_TYPOGRAPHY, fontAssets, typographyPresets, type TypographyId } from '@/constants/typography';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { loadTypography, saveTypography } from '@/features/settings/repository';

interface TypographyContextValue {
  selected: TypographyId;
  fonts: typeof typographyPresets[TypographyId]['fonts'];
  saving: boolean;
  selectTypography: (value: TypographyId) => Promise<void>;
}

const TypographyContext = createContext<TypographyContextValue | null>(null);

export function TypographyProvider({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [selected, setSelected] = useState<TypographyId>(DEFAULT_TYPOGRAPHY);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    // 저장한 설정과 폰트를 함께 준비해 시작할 때 글꼴이 바뀌는 깜빡임을 막는다.
    Promise.all([loadAsync({ ...fontAssets, Feather: require('@react-native-vector-icons/feather/fonts/Feather.ttf') }), loadTypography()]).then(([, value]) => {
      if (active) {
        setSelected(value);
        setReady(true);
      }
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) void SplashScreen.hideAsync().catch(() => {});
    });
    return () => { active = false; };
  }, [attempt]);

  async function selectTypography(value: TypographyId) {
    if (savingRef.current || value === selected) return;
    savingRef.current = true;
    setSaving(true);
    try {
      // 저장에 성공한 뒤 적용해야 실패했을 때 표시와 저장값이 달라지지 않는다.
      await saveTypography(value);
      setSelected(value);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (!ready) {
    return <View style={styles.startup}>
      {failed ? <>
        <Text style={styles.message} accessibilityRole="alert">화면을 준비하지 못했어요. 다시 시도해주세요.</Text>
        <Pressable accessibilityRole="button" style={styles.retry} onPress={() => { setFailed(false); setAttempt((value) => value + 1); }}>
          <Text style={styles.message}>다시 시도</Text>
        </Pressable>
      </> : <ActivityIndicator accessibilityLabel="앱 준비 중" color={theme.colors.olive} />}
    </View>;
  }

  return <TypographyContext.Provider value={{ selected, fonts: typographyPresets[selected].fonts, saving, selectTypography }}>
    {children}
  </TypographyContext.Provider>;
}

export function useTypography() {
  const context = useContext(TypographyContext);
  if (!context) throw new Error('TypographyProvider 안에서 사용해야 합니다.');
  return context;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  startup: { flex: 1, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md },
  message: { color: theme.colors.ink, fontSize: 14, textAlign: 'center' },
  retry: { padding: theme.spacing.md },
});
