import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { RecordImage } from '@/features/photos/RecordImage';
import type { CalendarDay } from '@/features/records/browse';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

/** 기록한 날을 표시한 한 달 달력. 사진이 있는 날은 사진으로, 글만 있는 날은 점으로 알린다. */
export function MonthCalendar({ weeks, selectedDay, onSelect }: {
  weeks: readonly (CalendarDay | null)[][]; selectedDay?: number; onSelect: (day: number) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.calendar}>
    <View style={styles.week}>{weekdays.map((name) => <AppText key={name} variant="caption" style={styles.weekday}>{name}</AppText>)}</View>
    {weeks.map((week, index) => <View key={index} style={styles.week}>
      {week.map((cell, column) => !cell ? <View key={column} style={styles.cell} /> : <Pressable key={column} accessibilityRole="button"
        accessibilityLabel={`${cell.day}일, ${cell.count ? `기록 ${cell.count}개` : '기록 없음'}`} accessibilityState={{ disabled: !cell.count, selected: cell.day === selectedDay }}
        disabled={!cell.count} onPress={() => onSelect(cell.day)} style={[styles.cell, !!cell.count && styles.recorded, cell.day === selectedDay && styles.selected]}>
        {cell.photo && <RecordImage photo={cell.photo} label="" style={styles.photo} />}
        <AppText style={[styles.day, !!cell.count && styles.recordedDay, !!cell.photo && styles.photoDay]}>{cell.day}</AppText>
        {!!cell.count && !cell.photo && <View style={styles.dot} />}
      </Pressable>)}
    </View>)}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  calendar: { gap: 3 },
  week: { flexDirection: 'row', gap: 3 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, color: theme.colors.muted },
  cell: { flex: 1, height: 38, borderRadius: 6, overflow: 'hidden', padding: 3 },
  recorded: { backgroundColor: theme.colors.selection },
  selected: { borderWidth: 2, borderColor: theme.colors.olive, padding: 1 },
  photo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 0 },
  day: { fontSize: 11, lineHeight: 14, color: theme.colors.muted },
  recordedDay: { color: theme.colors.navActive },
  // 사진 위의 숫자는 사진 색과 상관없이 읽히도록 흰 글자에 그림자를 둔다.
  photoDay: { color: theme.colors.white, textShadowColor: 'rgba(0, 0, 0, 0.6)', textShadowRadius: 3 },
  dot: { position: 'absolute', right: 5, bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.olive },
});
