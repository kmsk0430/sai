import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { theme } from '@/constants/theme';

interface Props {
  loading?: boolean;
  message?: string;
  onRetry?: () => void;
}

export function RecordFeedback({ loading, message, onRetry }: Props) {
  return (
    <View style={styles.container}>
      {loading ? <ActivityIndicator accessibilityLabel="기록 불러오는 중" color={theme.colors.olive} /> : (
        <>
          <AppText accessibilityRole="alert" style={styles.message}>{message}</AppText>
          {onRetry && <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
            <AppText style={styles.label}>다시 시도</AppText>
          </Pressable>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md },
  message: { color: theme.colors.muted, textAlign: 'center', lineHeight: 24 },
  retry: { padding: theme.spacing.md },
  label: { color: theme.colors.olive, fontSize: 16 },
});
