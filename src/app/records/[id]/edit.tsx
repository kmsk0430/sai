import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { getRecord } from '@/features/records/repository';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { RecordEditor } from '@/features/records/components/RecordEditor';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { RecordHeader } from '@/features/records/components/RecordHeader';

export default function EditRecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useCallback(() => getRecord(typeof id === 'string' ? id : ''), [id]);
  const { data: record, loading, failed, retry } = useRecordQuery(query);

  if (!loading && !failed && record) return <RecordEditor key={record.id} record={record} />;

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}><RecordHeader editing /></View>
    <RecordFeedback loading={loading} message={failed ? '기록을 불러오지 못했어요.' : '기록을 찾을 수 없어요. 내 기록으로 돌아가주세요.'} onRetry={failed ? retry : undefined} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  header: { paddingHorizontal: theme.spacing.lg, paddingTop: 12 },
});
