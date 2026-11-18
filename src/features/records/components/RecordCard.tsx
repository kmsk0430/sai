import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { RecordImage } from '@/features/photos/RecordImage';
import { placeLabel } from '@/features/places/place';
import { formatRecordDate, formatTime } from '@/features/records/format';
import type { MomentRecord } from '@/features/records/types';

export function RecordCard({ record, showDate = false }: { record: MomentRecord; showDate?: boolean }) {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const date = formatRecordDate(record.occurredAt);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${date} 기록, ${record.memo.slice(0, 80)}${record.isFavorite ? ', 아끼는 순간' : ''}`}
    onPress={() => router.navigate({ pathname: '/records/[id]', params: { id: record.id } })} style={record.photos.length ? styles.photoCard : styles.card}>
    {showDate && <AppText style={styles.date}>{date}</AppText>}
    {!!record.photos.length && <RecordImage key={record.photos[0].id} photo={record.photos[0]} label={`기록 사진${record.photos.length > 1 ? ` 외 ${record.photos.length - 1}장` : ''}`} style={styles.cover} />}
    {record.place && <AppText style={styles.place}>⌖ {placeLabel(record.place)}</AppText>}
    {!!record.memo && <AppText variant="body" numberOfLines={5} style={[styles.memo, record.photos.length > 0 && styles.photoMemo]}>{record.memo}</AppText>}
    <AppText style={styles.time}>{record.isFavorite ? '★ 아끼는 순간 · ' : ''}{formatTime(record.occurredAt)} · {record.photos.length ? `사진 ${record.photos.length}장` : '글로 남긴 순간'}</AppText>
  </Pressable>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  card: { borderLeftWidth: 2, borderLeftColor: theme.colors.quoteBorder, paddingLeft: 16, paddingRight: 12, paddingVertical: 8, marginHorizontal: theme.spacing.lg, marginBottom: 25 },
  photoCard: { marginHorizontal: theme.spacing.lg, marginBottom: 24 },
  date: { color: theme.colors.date, fontSize: 12, lineHeight: 20, marginBottom: 10 },
  cover: { width: '100%', height: 235, marginBottom: 13 },
  photoMemo: { fontSize: 14, lineHeight: 25.2 },
  memo: { color: theme.colors.ink, fontSize: 17, lineHeight: 30.6, marginBottom: 8 },
  place: { fontSize: 12, lineHeight: 20, color: theme.colors.action, marginBottom: 8 },
  time: { color: theme.colors.subtle, fontSize: 12, lineHeight: 16 },
});
