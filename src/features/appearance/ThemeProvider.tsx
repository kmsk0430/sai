import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Appearance, Platform, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import * as SplashScreen from 'expo-splash-screen';
import { darkTheme, lightTheme, resolveColorScheme, type AppTheme, type ColorScheme, type ThemeMode } from '@/constants/theme';
import { loadThemeMode, saveThemeMode } from '@/features/settings/repository';

interface ThemeContextValue {
  theme: AppTheme;
  colorScheme: ColorScheme;
  mode: ThemeMode;
  saving: boolean;
  selectMode: (mode: ThemeMode) => Promise<void>;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);

function setNativeMode(mode: ThemeMode) {
  if (Platform.OS !== 'web') Appearance.setColorScheme(mode === 'system' ? 'auto' : mode);
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>('system');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const colorScheme = resolveColorScheme(mode, system);
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  useEffect(() => {
    let active = true;
    void loadThemeMode().then((value) => {
      if (!active) return;
      setNativeMode(value);
      setMode(value); setReady(true);
    }).catch(() => {
      if (active) { setFailed(true); void SplashScreen.hideAsync().catch(() => {}); }
    });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.colors.paper).catch(() => {});
  }, [theme]);

  async function selectMode(value: ThemeMode) {
    if (savingRef.current || value === mode) return;
    savingRef.current = true; setSaving(true);
    try {
      // 저장 실패 때 화면과 저장값이 달라지지 않도록 성공한 뒤에 적용한다.
      await saveThemeMode(value);
      setNativeMode(value);
      setMode(value);
    } finally { savingRef.current = false; setSaving(false); }
  }

  if (!ready) return <View style={[styles.startup, { backgroundColor: theme.colors.paper }]}>
    {failed ? <>
      <Text accessibilityRole="alert" style={[styles.message, { color: theme.colors.ink }]}>화면 설정을 읽지 못했어요. 다시 시도해주세요.</Text>
      <Pressable accessibilityRole="button" style={styles.retry} onPress={() => { setFailed(false); setAttempt((value) => value + 1); }}>
        <Text style={[styles.message, { color: theme.colors.olive }]}>다시 시도</Text>
      </Pressable>
    </> : <ActivityIndicator accessibilityLabel="화면 모드 준비 중" color={theme.colors.olive} />}
  </View>;

  return <ThemeContext.Provider value={{ theme, colorScheme, mode, saving, selectMode }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('AppThemeProvider 안에서 사용해야 합니다.');
  return context;
}

const styles = StyleSheet.create({
  startup: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: lightTheme.spacing.lg, gap: lightTheme.spacing.md },
  message: { textAlign: 'center', lineHeight: 24 },
  retry: { padding: lightTheme.spacing.md, minHeight: 48 },
});
