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
    <Pressable accessibilityRole="button" accessibilityLabel="순간 남기기" onPress={() => router.navigate('/records/new')} style={styles.add}>
      <Feather name="plus" size={24} color={theme.colors.onOlive} accessible={false} />
    </Pressable>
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
  add: { backgroundColor: theme.colors.olive, borderRadius: theme.radius.round, width: 49, height: 49, alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: theme.colors.shadow, shadowOpacity: 0.13, shadowOffset: { width: 0, height: 4 }, shadowRadius: 6 },
});
