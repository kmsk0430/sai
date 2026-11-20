import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useOnboarding } from '@/features/onboarding/OnboardingProvider';

export default function OnboardingScreen() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const { finish } = useOnboarding();
  const [step, setStep] = useState<'intro' | 'location'>('intro');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (step !== 'location') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busyRef.current) { setError(''); setStep('intro'); }
      return true;
    });
    return () => subscription.remove();
  }, [step]);

  async function complete(enableLocation: boolean) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    try {
      // 완료하면 루트의 화면 접근 조건이 바뀌며 홈으로 이동한다.
      await finish(enableLocation);
    } catch {
      setError('선택을 저장하지 못했어요. 다시 시도해주세요. 기록은 그대로 유지돼요.');
      busyRef.current = false; setBusy(false);
    }
  }

  return <SafeAreaView style={styles.screen}>
    <View style={styles.container}>
      <View style={styles.header}>
        <AppText variant="brand" style={styles.brand}>사이<AppText style={styles.dot}>.</AppText></AppText>
        <AppText variant="caption" accessibilityLabel={`시작 안내 ${step === 'intro' ? '1' : '2'} / 2단계`} style={styles.progress}>{step === 'intro' ? '01' : '02'} / 02</AppText>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {step === 'intro' ? <>
          <AppText variant="caption" style={styles.eyebrow}>나에게 남기는 작은 기록</AppText>
          <AppText variant="title" accessibilityRole="header" style={styles.title}>평범한 날도,{ '\n' }남겨 두고 싶은 순간.</AppText>
          <AppText style={styles.description}>사진 한 장이나 짧은 한마디로 남겨보세요.{ '\n' }남긴 기록은 나중에 천천히 돌아볼 수 있어요.</AppText>
          <View style={styles.example}>
            <AppText variant="caption" style={styles.exampleLabel}>이를테면, 이런 순간</AppText>
            <AppText variant="body" style={styles.exampleText}>돌아오는 길,{ '\n' }바람이 좋아서 잠깐 걸었다.</AppText>
            <View style={styles.rule} />
            <AppText variant="caption" style={styles.exampleLabel}>사진만 있어도, 한마디만 있어도 괜찮아요.</AppText>
          </View>
          <AppText variant="caption" style={styles.footnote}>계정 없이 시작해요. 기록은 이 기기에만 보관되니, 앱을 지우기 전에는 설정에서 백업해 주세요.</AppText>
        </> : <>
          <View style={styles.locationMark}><Feather name="map-pin" size={30} color={theme.colors.olive} accessible={false} /></View>
          <AppText variant="title" accessibilityRole="header" style={styles.title}>촬영한 장소도{ '\n' }함께 남길까요?</AppText>
          <AppText style={styles.description}>사이에서 사진을 찍을 때{ '\n' }촬영 당시 위치를 함께 보관해요.</AppText>
          <View style={styles.details}>
            <AppText style={styles.detail}>촬영 위치를 주소로 바꿔 기록에 붙여요.</AppText>
            <AppText style={styles.detail}>예전에 찍은 사진에 지금 위치를 대신 넣지 않아요.</AppText>
            <AppText style={styles.detail}>나중에 설정에서 언제든 켜고 끌 수 있어요.</AppText>
          </View>
          <AppText variant="caption" style={styles.footnote}>{Platform.OS === 'web'
            ? '위치 저장은 모바일 앱에서 설정할 수 있어요. 지금은 건너뛰고 둘러보세요.'
            : '위치 저장을 선택하면 권한을 요청해요. 허용하지 않아도 사진과 글을 남길 수 있어요.'}</AppText>
        </>}
      </ScrollView>
      <View style={styles.footer}>
        {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
        {busy && <ActivityIndicator accessibilityLabel="시작 설정 저장 중" color={theme.colors.olive} style={styles.spinner} />}
        {step === 'intro' ? <Pressable accessibilityRole="button" onPress={() => setStep('location')} style={styles.primary}>
          <AppText style={styles.primaryText}>시작하기</AppText>
        </Pressable> : <>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || Platform.OS === 'web', busy }}
            disabled={busy || Platform.OS === 'web'} onPress={() => void complete(true)} style={[styles.primary, (busy || Platform.OS === 'web') && styles.disabled]}>
            <AppText style={styles.primaryText}>위치도 함께 남기기</AppText>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void complete(false)} style={styles.secondary}>
            <AppText style={styles.secondaryText}>지금은 건너뛰기</AppText>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { setError(''); setStep('intro'); }} style={styles.previous}>
            <Feather name="chevron-left" size={15} color={theme.colors.muted} accessible={false} /><AppText variant="caption" style={styles.footnote}>앱 소개 다시 보기</AppText>
          </Pressable>
        </>}
      </View>
    </View>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md },
  brand: { fontSize: 30, letterSpacing: -2 },
  dot: { color: theme.colors.brandAccent },
  progress: { color: theme.colors.muted, letterSpacing: 2 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.xl },
  eyebrow: { color: theme.colors.olive, marginBottom: theme.spacing.md, letterSpacing: 1 },
  title: { fontSize: 29, lineHeight: 44, marginBottom: theme.spacing.lg, letterSpacing: -1 },
  description: { fontSize: 14, lineHeight: 27, color: theme.colors.muted },
  example: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.button, padding: theme.spacing.lg, marginTop: theme.spacing.xl, marginBottom: theme.spacing.lg, backgroundColor: theme.colors.surface },
  exampleLabel: { color: theme.colors.muted },
  exampleText: { color: theme.colors.ink, marginTop: theme.spacing.md, marginBottom: theme.spacing.lg },
  rule: { height: 1, backgroundColor: theme.colors.border, marginBottom: theme.spacing.md },
  footnote: { color: theme.colors.muted, lineHeight: 22 },
  locationMark: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.colors.selection, alignItems: 'center', justifyContent: 'center', marginBottom: theme.spacing.lg },
  details: { gap: theme.spacing.sm, borderLeftWidth: 2, borderColor: theme.colors.quoteBorder, paddingLeft: theme.spacing.md, marginVertical: theme.spacing.lg },
  detail: { color: theme.colors.olive, lineHeight: 24 },
  footer: { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  primary: { minHeight: 52, padding: theme.spacing.md, borderRadius: theme.radius.button, backgroundColor: theme.colors.olive, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: theme.colors.onOlive, fontSize: 14 },
  secondary: { minHeight: 48, padding: theme.spacing.sm, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: theme.colors.olive },
  previous: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 44, justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  error: { color: theme.colors.error, lineHeight: 23 },
  spinner: { marginBottom: theme.spacing.sm },
});
