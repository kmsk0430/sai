import { placeLabel } from '@/features/places/place';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { theme } from '@/constants/theme';
import { RecordImage } from '@/features/photos/RecordImage';
import { listRecords } from '@/features/records/repository';
import { formatTime, localDateKey } from '@/features/records/format';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';

export default function HomeScreen() {
  const [limit, setLimit] = useState(50);
  const query = useCallback(() => listRecords(limit), [limit]);
  const { data: records, loading, failed, retry } = useRecordQuery(query);
  const now = new Date();

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <View style={styles.header}>
          <AppText variant="brand" style={styles.brand}>사이<AppText style={styles.dot}>.</AppText></AppText>
          <View style={styles.headerRight}>
            <AppText variant="caption" style={styles.private}>나만 보는 기록 ◦</AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="설정" onPress={() => router.push('/settings')} style={styles.settings}>
              <AppText variant="symbol" style={styles.settingsIcon}>⚙</AppText>
            </Pressable>
          </View>
        </View>
        {failed ? <RecordFeedback message="기록을 불러오지 못했어요." onRetry={retry} /> : loading ? (
          <RecordFeedback loading />
        ) : (
          <FlatList
            data={records}
            keyExtractor={(record) => record.id}
            contentContainerStyle={styles.list}
            ListHeaderComponent={<View style={styles.month}>
              <AppText style={styles.private}>{records?.length ? new Date(records[0].occurredAt).getFullYear() : now.getFullYear()}</AppText>
              <AppText variant="title" style={styles.heading}>{records?.length ? new Date(records[0].occurredAt).getMonth() + 1 : now.getMonth() + 1}월의 조각들</AppText>
              <AppText style={styles.description}>작은 순간들이 모여 나의 하루가 돼요.</AppText>
            </View>}
            ListEmptyComponent={<View style={styles.empty}>
              <AppText variant="body" style={styles.emptyTitle}>아직 남긴 순간이 없어요.</AppText>
              <AppText style={styles.description}>아래 + 버튼으로 첫 한마디를 남겨보세요.</AppText>
            </View>}
            renderItem={({ item, index }) => {
              const date = new Date(item.occurredAt);
              const previous = records?.[index - 1];
              const showDate = !previous || localDateKey(previous.occurredAt) !== localDateKey(item.occurredAt);
              const showMonth = previous && new Date(previous.occurredAt).getFullYear() * 12 + new Date(previous.occurredAt).getMonth() !== date.getFullYear() * 12 + date.getMonth();
              return <>
                {showMonth && <View style={styles.month}>
                  <AppText style={styles.private}>{date.getFullYear()}</AppText>
                  <AppText variant="title" style={styles.heading}>{date.getMonth() + 1}월의 조각들</AppText>
                </View>}
                {showDate && <View style={styles.dateRow}>
                  <AppText style={styles.date}>{String(date.getMonth() + 1).padStart(2, '0')}.{String(date.getDate()).padStart(2, '0')} {date.toLocaleDateString('ko-KR', { weekday: 'long' })}</AppText>
                  <View style={styles.rule} />
                </View>}
                <Pressable accessibilityRole="button" accessibilityLabel={`${date.toLocaleDateString('ko-KR')} 기록, ${item.memo.slice(0, 80)}`}
                  onPress={() => router.push({ pathname: '/records/[id]', params: { id: item.id } })} style={item.photos.length ? styles.photoCard : styles.card}>
                  {!!item.photos.length && <RecordImage key={item.photos[0].id} photo={item.photos[0]} label={`기록 사진${item.photos.length > 1 ? ` 외 ${item.photos.length - 1}장` : ''}`} style={styles.cover} />}
                  {item.place && <AppText style={styles.place}>⌖ {placeLabel(item.place)}</AppText>}
                  {!!item.memo && <AppText variant="body" numberOfLines={5} style={[styles.memo, item.photos.length > 0 && styles.photoMemo]}>{item.memo}</AppText>}
                  <AppText style={styles.time}>{formatTime(item.occurredAt)} · {item.photos.length ? `사진 ${item.photos.length}장` : '글로 남긴 순간'}</AppText>
                </Pressable>
              </>;
            }}
            ListFooterComponent={records?.length === limit ? <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + 50)} style={styles.more}><AppText style={styles.date}>이전 기록 더 보기</AppText></Pressable> : undefined}
          />
        )}
        <View style={styles.bottom}>
          <View accessibilityRole="tab" accessibilityState={{ selected: true }} style={styles.navItem}>
            <AppText variant="symbol" style={styles.navIcon}>▤</AppText><AppText style={styles.navSelected}>기록</AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="순간 남기기" onPress={() => router.push('/records/new')} style={styles.add}>
            <AppText variant="symbol" style={styles.addLabel}>+</AppText>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="찾기" accessibilityState={{ disabled: true }} disabled style={styles.navItem}>
            <AppText variant="symbol" style={styles.searchIcon}>⌕</AppText><AppText style={styles.navLabel}>찾기</AppText>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.spacing.lg, paddingTop: 14, paddingBottom: 12 },
  headerRight: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  settings: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  settingsIcon: { color: theme.colors.muted, fontSize: 21 },
  brand: { fontSize: 28, letterSpacing: -2, color: theme.colors.ink },
  dot: { color: theme.colors.brandAccent },
  private: { fontSize: 11, color: theme.colors.muted },
  list: { paddingBottom: theme.spacing.lg },
  month: { paddingHorizontal: theme.spacing.lg, paddingTop: 17, paddingBottom: 25 },
  heading: { fontSize: 30, fontWeight: '400', letterSpacing: -1, color: theme.colors.ink, marginTop: 7, marginBottom: 8 },
  description: { fontSize: 12, lineHeight: 21, color: theme.colors.muted },
  empty: { padding: theme.spacing.lg, gap: 12, marginTop: 48 },
  emptyTitle: { color: theme.colors.ink, fontSize: 17 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: theme.spacing.lg, marginBottom: 13 },
  date: { color: theme.colors.date, fontSize: 10, letterSpacing: 1 },
  rule: { height: 1, backgroundColor: theme.colors.border, flex: 1 },
  card: { borderLeftWidth: 2, borderLeftColor: theme.colors.quoteBorder, paddingLeft: 16, paddingRight: 12, paddingVertical: 8, marginHorizontal: theme.spacing.lg, marginBottom: 25 },
  photoCard: { marginHorizontal: theme.spacing.lg, marginBottom: 24 },
  cover: { width: '100%', height: 235, marginBottom: 13 },
  photoMemo: { fontSize: 14, lineHeight: 25.2 },
  memo: { color: theme.colors.ink, fontSize: 17, lineHeight: 30.6, marginBottom: 8 },
  place: { fontSize: 10, lineHeight: 20, color: theme.colors.action, marginBottom: 8 },
  time: { color: theme.colors.subtle, fontSize: 9, lineHeight: 16 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: theme.colors.navBorder, paddingTop: 12, paddingHorizontal: 26, paddingBottom: 19 },
  navItem: { minWidth: 44, minHeight: 49, alignItems: 'center', justifyContent: 'center', gap: 4 },
  navIcon: { fontSize: 20, lineHeight: 24, color: theme.colors.navActive },
  searchIcon: { fontSize: 24, lineHeight: 24, color: theme.colors.navMuted },
  navSelected: { color: theme.colors.navActive, fontSize: 10 },
  navLabel: { color: theme.colors.navMuted, fontSize: 10 },
  add: { backgroundColor: theme.colors.olive, borderRadius: theme.radius.round, width: 49, height: 49, alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: theme.colors.shadow, shadowOpacity: 0.13, shadowOffset: { width: 0, height: 4 }, shadowRadius: 6 },
  addLabel: { color: theme.colors.white, fontSize: 27, lineHeight: 32, includeFontPadding: false, textAlign: 'center' },
  more: { padding: theme.spacing.md, alignItems: 'center' },
});
