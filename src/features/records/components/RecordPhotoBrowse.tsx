import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { RecordImage } from '@/features/photos/RecordImage';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { formatRecordDate } from '@/features/records/format';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { listPhotoRecords } from '@/features/records/repository';
import type { MomentRecord, RecordPhoto } from '@/features/records/types';

const COLUMNS = 3;
const PAGE = 60;
interface Tile { photo: RecordPhoto; recordId: string; occurredAt: string }
type Row = { key: string; title: string } | { key: string; tiles: Tile[] };

/** 달이 바뀌는 곳에 제목 줄을 넣고 사진을 세 장씩 한 줄로 묶는다. */
function buildRows(records: readonly MomentRecord[]): Row[] {
  const rows: Row[] = [];
  let month = '';
  let line: Tile[] = [];
  const flush = () => { if (line.length) { rows.push({ key: line[0].photo.id, tiles: line }); line = []; } };
  for (const record of records) {
    const date = new Date(record.occurredAt);
    const title = `${date.getFullYear()}년 ${date.getMonth() + 1}월`;
    if (title !== month) { flush(); month = title; rows.push({ key: title, title }); }
    for (const photo of record.photos) {
      line.push({ photo, recordId: record.id, occurredAt: record.occurredAt });
      if (line.length === COLUMNS) flush();
    }
  }
  flush();
  return rows;
}

/** 글이 떠오르지 않을 때 사진을 보고 기록을 찾는다. 사진을 누르면 그 기록으로 간다. */
export function RecordPhotoBrowse({ favoritesOnly }: { favoritesOnly: boolean }) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [limit, setLimit] = useState(PAGE);
  const key = `${favoritesOnly}`;
  const query = useCallback(async () => ({ key, records: await listPhotoRecords(favoritesOnly, limit) }), [key, favoritesOnly, limit]);
  const { data, loading, failed, retry } = useRecordQuery(query);
  const records = data?.key === key ? data.records : undefined;

  if (failed) return <RecordFeedback message="사진을 불러오지 못했어요." onRetry={retry} />;
  if (loading || !records) return <RecordFeedback loading />;
  return <FlatList data={buildRows(records)} keyExtractor={(row) => row.key} contentContainerStyle={styles.list}
    ListEmptyComponent={<View style={styles.empty}>
      <AppText variant="body" style={styles.emptyTitle}>{favoritesOnly ? '아끼는 순간에 사진이 아직 없어요.' : '사진으로 남긴 순간이 아직 없어요.'}</AppText>
      <AppText style={styles.description}>사진을 붙여 남긴 기록이 여기에 모여요.</AppText>
    </View>}
    renderItem={({ item }) => 'title' in item ? <AppText style={styles.month}>{item.title}</AppText> : <View style={styles.row}>
      {item.tiles.map((tile) => <Pressable key={tile.photo.id} accessibilityRole="button" accessibilityLabel={`${formatRecordDate(tile.occurredAt)} 기록의 사진`}
        onPress={() => router.navigate({ pathname: '/records/[id]', params: { id: tile.recordId } })} style={styles.tile}>
        <RecordImage photo={tile.photo} label="" style={styles.image} />
      </Pressable>)}
      {Array.from({ length: COLUMNS - item.tiles.length }, (_, index) => <View key={index} style={styles.tile} />)}
    </View>}
    ListFooterComponent={records.length === limit ? <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + PAGE)} style={styles.more}>
      <AppText style={styles.moreLabel}>사진 더 보기</AppText>
    </Pressable> : undefined} />;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  list: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg, flexGrow: 1 },
  month: { fontSize: 12, lineHeight: 20, color: theme.colors.date, letterSpacing: 1, marginTop: theme.spacing.md, marginBottom: theme.spacing.sm },
  row: { flexDirection: 'row', gap: 3, marginBottom: 3 },
  tile: { flex: 1, aspectRatio: 1 },
  image: { width: '100%', height: '100%' },
  empty: { paddingVertical: theme.spacing.lg, gap: theme.spacing.md },
  emptyTitle: { fontSize: 17, lineHeight: 29 },
  description: { fontSize: 12, lineHeight: 22, color: theme.colors.muted },
  more: { padding: theme.spacing.md, minHeight: 48, alignItems: 'center' },
  moreLabel: { fontSize: 12, color: theme.colors.muted },
});
