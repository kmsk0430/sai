import { Feather } from '@react-native-vector-icons/feather';
import { useCallback, useState } from 'react';
import { BackHandler, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { RecordImage } from '@/features/photos/RecordImage';
import { groupPlaces } from '@/features/records/browse';
import { RecordCard } from '@/features/records/components/RecordCard';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { formatRecordDate } from '@/features/records/format';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { listPlaceRows, listRecordsByIds } from '@/features/records/repository';

const PAGE = 50;

/** 장소가 붙은 기록을 동네나 장소 이름으로 묶어 보여주고, 하나를 고르면 그곳의 기록만 보여준다. */
export function RecordPlaceBrowse({ favoritesOnly }: { favoritesOnly: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [label, setLabel] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const placesQuery = useCallback(async () => {
    const { rows, total } = await listPlaceRows(favoritesOnly);
    return { favoritesOnly, groups: groupPlaces(rows), without: total - rows.length };
  }, [favoritesOnly]);
  const places = useRecordQuery(placesQuery);
  const groups = places.data?.favoritesOnly === favoritesOnly ? places.data.groups : undefined;
  // 고른 장소의 기록이 모두 지워졌으면 목록으로 돌아온다.
  const group = groups?.find((item) => item.label === label);
  const ids = group?.ids.slice(0, limit).join(',') ?? '';
  const recordsQuery = useCallback(async () => ({ ids, records: await listRecordsByIds(ids ? ids.split(',') : []) }), [ids]);
  const result = useRecordQuery(recordsQuery);
  const records = result.data?.ids === ids ? result.data.records : undefined;

  // 장소를 고른 상태에서 Android 뒤로가기는 화면을 떠나지 않고 장소 목록으로 돌아간다.
  const viewing = !!group;
  useFocusEffect(useCallback(() => {
    if (!viewing) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { setLabel(null); return true; });
    return () => subscription.remove();
  }, [viewing]));

  if (places.failed) return <RecordFeedback message="장소를 불러오지 못했어요." onRetry={places.retry} />;
  if (places.loading || !groups) return <RecordFeedback loading />;

  if (group) return <View style={styles.flex}>
    <View style={styles.bar}>
      <AppText numberOfLines={1} style={styles.barLabel}>{group.label}</AppText>
      <Pressable accessibilityRole="button" onPress={() => setLabel(null)} style={styles.back}>
        <Feather name="chevron-left" size={14} color={theme.colors.olive} accessible={false} /><AppText style={styles.backLabel}>장소 목록</AppText>
      </Pressable>
    </View>
    {result.failed ? <RecordFeedback message="기록을 불러오지 못했어요." onRetry={result.retry} /> : !records ? <RecordFeedback loading /> : <FlatList
      data={records} keyExtractor={(item) => item.id} contentContainerStyle={styles.records}
      renderItem={({ item }) => <RecordCard record={item} showDate />}
      ListFooterComponent={group.ids.length > limit ? <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + PAGE)} style={styles.more}>
        <AppText style={styles.detail}>순간 더 보기</AppText>
      </Pressable> : undefined} />}
  </View>;

  return <FlatList data={groups} keyExtractor={(item) => item.label} contentContainerStyle={styles.list}
    ListHeaderComponent={groups.length ? <AppText style={styles.heading}>자주 남긴 곳부터</AppText> : undefined}
    ListEmptyComponent={<View style={styles.empty}>
      <AppText variant="body" style={styles.emptyTitle}>{favoritesOnly ? '아끼는 순간에 장소가 아직 없어요.' : '장소를 남긴 순간이 아직 없어요.'}</AppText>
      <AppText style={styles.description}>장소 이름이나 주소가 있는 기록이 여기에 모여요.</AppText>
    </View>}
    renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`${item.label}, 기록 ${item.count}개`}
      onPress={() => { setLimit(PAGE); setLabel(item.label); }} style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
      {item.photo ? <RecordImage photo={item.photo} label="" style={styles.cover} />
        : <View style={[styles.cover, styles.noCover]}><Feather name="map-pin" size={18} color={theme.colors.olive} accessible={false} /></View>}
      <View style={styles.labels}>
        <AppText numberOfLines={1} style={styles.name}>{item.label}</AppText>
        <AppText variant="caption" style={styles.detail}>최근 {formatRecordDate(item.latestAt)}</AppText>
      </View>
      <AppText variant="caption" style={styles.detail}>{item.count}개</AppText>
    </Pressable>}
    ListFooterComponent={groups.length && places.data && places.data.without > 0
      ? <AppText variant="caption" style={styles.without}>장소가 없는 기록 {places.data.without}개는 여기에 나오지 않아요.</AppText> : undefined} />;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.lg, flexGrow: 1 },
  heading: { fontSize: 12, lineHeight: 20, color: theme.colors.muted, marginTop: theme.spacing.md, marginBottom: theme.spacing.xs },
  place: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, minHeight: 68, paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderColor: theme.colors.border },
  pressed: { opacity: 0.65 },
  cover: { width: 48, height: 48 },
  noCover: { alignItems: 'center', justifyContent: 'center', borderRadius: 3, backgroundColor: theme.colors.selection },
  labels: { flex: 1, gap: 2 },
  name: { fontSize: 15, color: theme.colors.ink },
  detail: { fontSize: 12, color: theme.colors.muted },
  without: { color: theme.colors.muted, marginTop: theme.spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.colors.border },
  barLabel: { flex: 1, fontSize: 16, color: theme.colors.navActive },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 48 },
  backLabel: { fontSize: 12, color: theme.colors.olive },
  records: { paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.lg },
  more: { padding: theme.spacing.md, minHeight: 48, alignItems: 'center' },
  empty: { paddingVertical: theme.spacing.lg, gap: theme.spacing.md },
  emptyTitle: { fontSize: 17, lineHeight: 29 },
  description: { fontSize: 12, lineHeight: 22, color: theme.colors.muted },
});
