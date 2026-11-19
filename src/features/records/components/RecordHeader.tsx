import { Feather } from '@react-native-vector-icons/feather';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

interface Props {
  detail?: boolean;
  saving?: boolean;
  editing?: boolean;
  onEdit?: () => void;
}

export function RecordHeader({ detail = false, saving = false, editing = false, onEdit }: Props) {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" disabled={saving} accessibilityState={{ disabled: saving }} onPress={goBack} style={styles.back}>
        <Feather name="chevron-left" size={15} color={theme.colors.back} accessible={false} /><AppText style={styles.backLabel}>돌아가기</AppText>
      </Pressable>
      <AppText style={styles.title}>{detail ? '나만 보는 순간 ◦' : editing ? '기록 수정' : '순간 남기기'}</AppText>
      <View style={styles.right}>
        {detail ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving || !onEdit }} disabled={saving || !onEdit} onPress={onEdit} style={styles.edit}>
          <AppText style={styles.backLabel}>수정</AppText>
        </Pressable> : null}
      </View>
    </View>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 24 },
  back: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 44, justifyContent: 'center', minWidth: 76 },
  backLabel: { fontSize: 13, color: theme.colors.back },
  title: { flex: 1, textAlign: 'center', fontSize: 12, color: theme.colors.muted },
  right: { minWidth: 76, alignItems: 'flex-end' },
  edit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
});
