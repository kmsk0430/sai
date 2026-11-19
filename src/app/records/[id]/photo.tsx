import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { getRecord } from '@/features/records/repository';
import { SettingsHeader } from '@/features/settings/SettingsHeader';

export default function RecordPhotoScreen() {
  const { id, photoId } = useLocalSearchParams<{ id: string; photoId: string }>();
  const styles = useThemedStyles(createStyles);
  const query = useCallback(() => getRecord(typeof id === 'string' ? id : ''), [id]);
  const { data, loading, failed, retry } = useRecordQuery(query);
  const index = data?.photos.findIndex((photo) => photo.id === photoId) ?? -1;
  const photo = data?.photos[index];

  return <SafeAreaView style={styles.screen}>
    <View style={styles.header}><SettingsHeader title="기록 사진" /></View>
    {loading ? <RecordFeedback loading />
      : failed ? <RecordFeedback message="사진을 불러오지 못했어요." onRetry={retry} />
      : photo ? <PhotoViewer key={photo.id} photo={photo} label={`${index + 1}번 기록 사진`} />
      : <RecordFeedback message="사진을 찾을 수 없어요." />}
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  header: { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm },
});
