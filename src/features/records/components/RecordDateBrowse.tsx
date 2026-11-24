import { Feather } from '@react-native-vector-icons/feather';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { buildCalendar, countMonths, monthRange, type MonthKey } from '@/features/records/browse';
import { MonthCalendar } from '@/features/records/components/MonthCalendar';
import { MonthPicker } from '@/features/records/components/MonthPicker';
import { RecordCard } from '@/features/records/components/RecordCard';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { listRecordDates, listRecordsBetween } from '@/features/records/repository';
import type { MomentRecord } from '@/features/records/types';

/** 달을 골라 그 달의 기록을 훑어본다. 달력은 필요할 때만 펼치고, 날짜를 누르면 그날 기록으로 옮겨 간다. */
export function RecordDateBrowse({ favoritesOnly }: { favoritesOnly: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const list = useRef<FlatList<MomentRecord>>(null);
  const [picked, setPicked] = useState<MonthKey | null>(null);
  const [picking, setPicking] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selected, setSelected] = useState<{ month: string; day: number } | null>(null);

  const datesQuery = useCallback(() => listRecordDates(favoritesOnly), [favoritesOnly]);
  const dates = useRecordQuery(datesQuery);
  const months = countMonths(dates.data ?? []);
  // 고른 달의 기록이 모두 지워졌거나 아직 고르지 않았으면 가장 최근 달을 보여준다.
  const current = (picked && months.find((item) => item.year === picked.year && item.month === picked.month)) || months[0];
  const year = current?.year;
  const month = current?.month;
  const key = current ? `${year}-${month}-${favoritesOnly}` : '';
  const recordsQuery = useCallback(async () => {
    if (year === undefined || month === undefined) return { key, records: [] as MomentRecord[] };
    const range = monthRange({ year, month });
    return { key, records: await listRecordsBetween(range.from, range.to, favoritesOnly) };
  }, [key, year, month, favoritesOnly]);
  const result = useRecordQuery(recordsQuery);
  const records = result.data?.key === key ? result.data.records : undefined;

  if (dates.failed) return <RecordFeedback message="기록을 불러오지 못했어요." onRetry={dates.retry} />;
  if (dates.loading) return <RecordFeedback loading />;
  if (!current) return <View style={styles.empty}>
    <AppText variant="body" style={styles.emptyTitle}>{favoritesOnly ? '아끼는 순간이 아직 없어요.' : '아직 남긴 순간이 없어요.'}</AppText>
    <AppText style={styles.description}>{favoritesOnly ? '기록 상세에서 아끼는 순간을 눌러보세요.' : '기록을 남기면 달별로 돌아볼 수 있어요.'}</AppText>
  </View>;

  function selectDay(day: number) {
    const index = records?.findIndex((record) => new Date(record.occurredAt).getDate() === day) ?? -1;
    if (index < 0) return;
    setSelected({ month: key, day });
    list.current?.scrollToIndex({ index, animated: true });
  }

  return <View style={styles.flex}>
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${current.year}년 ${current.month + 1}월, 다른 달 고르기`} onPress={() => setPicking(true)} style={styles.month}>
        <AppText style={styles.monthLabel}>{current.year}년 {current.month + 1}월</AppText>
        <Feather name="chevron-down" size={16} color={theme.colors.navActive} accessible={false} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: calendarOpen }} onPress={() => setCalendarOpen((open) => !open)} style={styles.toggle}>
        <Feather name="calendar" size={14} color={theme.colors.olive} accessible={false} />
        <AppText style={styles.toggleLabel}>{calendarOpen ? '달력 접기' : '달력 보기'}</AppText>
      </Pressable>
    </View>
    {calendarOpen && <View style={styles.calendar}>
      <MonthCalendar weeks={buildCalendar(current, records ?? [])} selectedDay={selected?.month === key ? selected.day : undefined} onSelect={selectDay} />
    </View>}
    {result.failed ? <RecordFeedback message="기록을 불러오지 못했어요." onRetry={result.retry} /> : !records ? <RecordFeedback loading /> : <FlatList
      ref={list} data={records} keyExtractor={(item) => item.id} contentContainerStyle={styles.list}
      renderItem={({ item }) => <RecordCard record={item} showDate />}
      // 카드 높이가 제각각이라 아직 그리지 않은 위치는 어림한 곳으로 먼저 옮긴 뒤 다시 맞춘다.
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
        setTimeout(() => list.current?.scrollToIndex({ index, animated: false }), 80);
      }} />}
    {picking && <MonthPicker months={months} current={current} onClose={() => setPicking(false)}
      onSelect={(next) => { setPicked(next); setPicking(false); list.current?.scrollToOffset({ offset: 0, animated: false }); }} />}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.spacing.lg, borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.colors.border },
  month: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 48 },
  monthLabel: { fontSize: 16, color: theme.colors.navActive },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 34, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.colors.olive, borderRadius: theme.radius.pill },
  toggleLabel: { fontSize: 12, color: theme.colors.olive },
  calendar: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, borderBottomWidth: 1, borderColor: theme.colors.border },
  list: { paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.lg },
  empty: { padding: theme.spacing.lg, gap: theme.spacing.md },
  emptyTitle: { fontSize: 17, lineHeight: 29 },
  description: { fontSize: 12, lineHeight: 22, color: theme.colors.muted },
});
