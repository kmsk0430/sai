import { Feather } from '@react-native-vector-icons/feather';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

export function RecordNavigation({ active }: { active: 'home' | 'search' }) {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  return <View style={styles.bottom}>
    <Pressable accessibilityRole="tab" accessibilityLabel="기록" accessibilityState={{ selected: active === 'home' }} onPress={() => { if (active !== 'home') router.dismissTo('/'); }} style={styles.item}>
      <Feather name="book-open" size={20} color={active === 'home' ? theme.colors.navActive : theme.colors.navMuted} accessible={false} /><AppText style={[styles.label, active === 'home' && styles.selected]}>기록</AppText>
    </Pressable>
    {/* 남기는 두 가지 방법을 한곳에 둔다. 기본 동작인 쓰기만 색을 채워 구분한다. */}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="바로 촬영해 남기기" onPress={() => router.navigate({ pathname: '/records/new', params: { camera: '1' } })} style={[styles.action, styles.capture]}>
        <Feather name="camera" size={22} color={theme.colors.olive} accessible={false} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="순간 남기기" onPress={() => router.navigate('/records/new')} style={[styles.action, styles.add]}>
        <Feather name="plus" size={24} color={theme.colors.onOlive} accessible={false} />
      </Pressable>
    </View>
    <Pressable accessibilityRole="tab" accessibilityLabel="찾기" accessibilityState={{ selected: active === 'search' }} onPress={() => { if (active !== 'search') router.navigate('/search'); }} style={styles.item}>
      <Feather name="search" size={20} color={active === 'search' ? theme.colors.navActive : theme.colors.navMuted} accessible={false} /><AppText style={[styles.label, active === 'search' && styles.selected]}>찾기</AppText>
    </Pressable>
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: theme.colors.navBorder, paddingTop: 12, paddingHorizontal: 26, paddingBottom: 19 },
  item: { minWidth: 44, minHeight: 49, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { color: theme.colors.navMuted, fontSize: 12 },
  selected: { color: theme.colors.navActive },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  action: { borderRadius: theme.radius.round, width: 49, height: 49, alignItems: 'center', justifyContent: 'center' },
  capture: { borderWidth: 1.5, borderColor: theme.colors.olive, backgroundColor: theme.colors.paper },
  add: { backgroundColor: theme.colors.olive, elevation: 3, shadowColor: theme.colors.shadow, shadowOpacity: 0.13, shadowOffset: { width: 0, height: 4 }, shadowRadius: 6 },
});
