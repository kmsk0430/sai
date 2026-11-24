import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import type { MonthCount, MonthKey } from '@/features/records/browse';

/** 기록이 있는 달만 고를 수 있게 달마다 기록 수를 함께 보여준다. */
export function MonthPicker({ months, current, onSelect, onClose }: {
  months: readonly MonthCount[]; current: MonthKey; onSelect: (month: MonthKey) => void; onClose: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const [year, setYear] = useState(current.year);
  const yearList = useRef<ComponentRef<typeof ScrollView>>(null);
  const years = [...new Set(months.map((item) => item.year))].sort((a, b) => a - b);
  return <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <Pressable accessibilityRole="button" accessibilityLabel="달 고르기 닫기" style={styles.backdrop} onPress={onClose} />
    <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
      <AppText accessibilityRole="header" style={styles.title}>어느 달로 갈까요?</AppText>
      {/* 기록한 해가 많으면 한 줄에 다 들어가지 않으므로 가로로 넘겨 보게 한다. 열었을 때 고른 해가 보이도록 그 자리로 옮긴다. */}
      <ScrollView ref={yearList} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="연도" contentContainerStyle={styles.years}>
        {years.map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value}년`} accessibilityState={{ checked: value === year }}
          onPress={() => setYear(value)} style={[styles.year, value === year && styles.selected]}
          onLayout={value === current.year ? (event) => yearList.current?.scrollTo({ x: Math.max(0, event.nativeEvent.layout.x - 48), animated: false }) : undefined}>
          <AppText style={[styles.yearLabel, value === year && styles.selectedLabel]}>{value}</AppText>
        </Pressable>)}
      </ScrollView>
      <View style={styles.months}>
        {Array.from({ length: 12 }, (_, month) => {
          const count = months.find((item) => item.year === year && item.month === month)?.count ?? 0;
          const selected = year === current.year && month === current.month;
          return <Pressable key={month} accessibilityRole="button" accessibilityLabel={`${year}년 ${month + 1}월, ${count ? `기록 ${count}개` : '기록 없음'}`}
            accessibilityState={{ disabled: !count, selected }} disabled={!count} onPress={() => onSelect({ year, month })}
            style={[styles.month, selected && styles.selected, !count && styles.empty]}>
            <AppText style={[styles.monthLabel, selected && styles.selectedLabel, !count && styles.emptyLabel]}>{month + 1}월</AppText>
            <AppText variant="caption" style={[styles.count, !count && styles.emptyLabel]}>{count ? `${count}개` : '없음'}</AppText>
          </Pressable>;
        })}
      </View>
    </View>
  </Modal>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  sheet: { backgroundColor: theme.colors.paper, borderTopLeftRadius: theme.radius.round, borderTopRightRadius: theme.radius.round, padding: theme.spacing.lg, gap: theme.spacing.md },
  title: { fontSize: 17, color: theme.colors.ink },
  years: { gap: theme.spacing.sm },
  year: { minWidth: 76, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.button, borderWidth: 1, borderColor: theme.colors.border },
  yearLabel: { fontSize: 13, color: theme.colors.muted },
  months: { flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.sm, justifyContent: 'space-between' },
  month: { width: '23.5%', minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: theme.radius.button, borderWidth: 1, borderColor: theme.colors.border },
  selected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  empty: { borderStyle: 'dashed', opacity: 0.55 },
  monthLabel: { fontSize: 14, color: theme.colors.ink },
  selectedLabel: { color: theme.colors.olive },
  emptyLabel: { color: theme.colors.muted },
  count: { fontSize: 11, color: theme.colors.muted },
});
