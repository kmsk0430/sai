import { Feather } from '@react-native-vector-icons/feather';
import { useDialog } from '@/components/DialogProvider';
import { placeLabel } from '@/features/places/place';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { RecordImage } from '@/features/photos/RecordImage';
import { deleteRecord, getRecord, setRecordFavorite } from '@/features/records/repository';
import { englishMonth, formatTime } from '@/features/records/format';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { RecordHeader } from '@/features/records/components/RecordHeader';

export default function RecordDetailScreen() {
  const showDialog = useDialog();
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useCallback(() => getRecord(typeof id === 'string' ? id : ''), [id]);
  const { data: record, loading, failed, retry, updateData } = useRecordQuery(query);
  const [favoriting, setFavoriting] = useState(false);
  const [favoriteError, setFavoriteError] = useState('');
  const favoritingRef = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const deletingRef = useRef(false);
  const confirmingRef = useRef(false);
  const disablePrevention = usePreventRemove(deleting);

  async function performDelete() {
    if (!record || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteRecord(record.id);
    } catch {
      setDeleteError('기록을 삭제하지 못했어요. 다시 시도해주세요.');
      deletingRef.current = false;
      setDeleting(false);
      return;
    }
    setDeleting(false);
    disablePrevention();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function toggleFavorite() {
    if (!record || favoritingRef.current || deletingRef.current) return;
    favoritingRef.current = true;
    setFavoriting(true);
    setFavoriteError('');
    try {
      const next = !record.isFavorite;
      await setRecordFavorite(record.id, next);
      updateData({ ...record, isFavorite: next });
    } catch {
      setFavoriteError('아끼는 순간을 저장하지 못했어요. 다시 눌러주세요.');
    } finally { favoritingRef.current = false; setFavoriting(false); }
  }

  function confirmDelete() {
    if (deletingRef.current || favoritingRef.current || confirmingRef.current) return;
    confirmingRef.current = true;
    showDialog('기록을 삭제할까요?', '삭제한 기록은 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel', onPress: () => { confirmingRef.current = false; } },
      { text: '삭제', style: 'destructive', onPress: () => { confirmingRef.current = false; void performDelete(); } },
    ], { cancelable: true, onDismiss: () => { confirmingRef.current = false; } });
  }

  const date = record ? new Date(record.occurredAt) : undefined;

  return (
    <SafeAreaView style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <RecordHeader detail saving={deleting} onEdit={!loading && !failed && record ? () => router.navigate({ pathname: '/records/[id]/edit', params: { id: record.id } }) : undefined} />
        {loading ? <RecordFeedback loading /> : failed ? (
          <RecordFeedback message="기록을 불러오지 못했어요." onRetry={retry} />
        ) : !record || !date ? <RecordFeedback message="기록을 찾을 수 없어요. 내 기록으로 돌아가주세요." /> : (
          <>
            <View style={styles.dateRow}>
              <AppText variant="number" style={styles.day}>{date.getDate()}</AppText>
              <View style={styles.dateText}>
                <AppText variant="date" style={styles.month}>{englishMonth(record.occurredAt)}</AppText>
                <AppText style={styles.weekday}>{date.getFullYear()} · {date.toLocaleDateString('ko-KR', { weekday: 'long' })}</AppText>
              </View>
            </View>
            {record.photos.map((photo, index) => <View key={photo.id} style={styles.photo}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}번 기록 사진 크게 보기`}
                disabled={deleting} onPress={() => router.navigate({ pathname: '/records/[id]/photo', params: { id: record.id, photoId: photo.id } })}>
                <RecordImage photo={photo} label={`${index + 1}번 기록 사진`} contain style={{ width: '100%', aspectRatio: photo.width && photo.height ? Math.max(0.5, Math.min(2, photo.width / photo.height)) : 4 / 3 }} />
              </Pressable>
              {record.photos.length > 1 && <AppText variant="caption" style={styles.photoNumber}>{index + 1} / {record.photos.length}</AppText>}
            </View>)}
            {record.place && <View style={styles.placeRow}><Feather name="map-pin" size={16} color={theme.colors.action} accessible={false} /><AppText style={styles.place}>{placeLabel(record.place)}</AppText></View>}
            {!!record.memo && <AppText variant="body" selectable style={[styles.memo, record.photos.length > 0 && styles.photoMemo]}>{record.memo}</AppText>}
            <View style={styles.end}>
              <AppText style={styles.small}>{formatTime(record.occurredAt)}</AppText>
              <AppText style={styles.small}>나에게 남긴 기록</AppText>
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: deleting }} disabled={deleting} onPress={() => router.navigate({ pathname: '/records/[id]/share', params: { id: record.id } })} style={styles.action}><Feather name="share-2" size={14} color={theme.colors.action} accessible={false} /><AppText style={styles.actionLabel}>이 순간 나누기</AppText></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="아끼는 순간" accessibilityState={{ selected: !!record.isFavorite, disabled: favoriting || deleting, busy: favoriting }} disabled={favoriting || deleting}
                onPress={() => void toggleFavorite()} style={[styles.action, record.isFavorite && styles.favoriteSelected]}>
                <Feather name="star" size={14} color={record.isFavorite ? theme.colors.olive : theme.colors.action} accessible={false} />
                <AppText style={styles.actionLabel}>아끼는 순간</AppText>
              </Pressable>
            </View>
            {!!favoriteError && <AppText accessibilityRole="alert" style={styles.deleteError}>{favoriteError}</AppText>}
            {!!deleteError && <AppText accessibilityRole="alert" style={styles.deleteError}>{deleteError}</AppText>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: deleting, busy: deleting }} disabled={deleting} onPress={confirmDelete} style={styles.delete}>
              {deleting ? <ActivityIndicator accessibilityLabel="기록 삭제 중" color={theme.colors.olive} /> : <AppText style={styles.deleteLabel}>기록 삭제</AppText>}
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: 30 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 30, marginBottom: 24 },
  day: { fontSize: 52, color: theme.colors.dateNumber },
  dateText: { gap: 5 },
  month: { color: theme.colors.dateDetail, fontSize: 12, letterSpacing: 2 },
  weekday: { color: theme.colors.dateDetail, fontSize: 12, lineHeight: 20 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, marginTop: 12 },
  place: { flexShrink: 1, color: theme.colors.action, fontSize: 12, lineHeight: 23 },
  photo: { marginBottom: theme.spacing.md },
  photoNumber: { textAlign: 'right', color: theme.colors.muted },
  photoMemo: { fontSize: 17, lineHeight: 34, marginTop: 25, marginBottom: 35 },
  memo: { fontSize: 24, lineHeight: 45.6, letterSpacing: -0.5, color: theme.colors.ink, marginTop: 55, marginBottom: 80 },
  end: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.detailBorder, paddingBottom: 30 },
  small: { fontSize: 12, color: theme.colors.hint },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 23 },
  favoriteSelected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  action: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, borderWidth: 1, borderColor: theme.colors.actionBorder, borderRadius: theme.radius.pill, padding: 10, minHeight: 44, justifyContent: 'center' },
  delete: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingVertical: theme.spacing.sm },
  deleteLabel: { fontSize: 12, color: theme.colors.error },
  deleteError: { color: theme.colors.error, fontSize: 12, lineHeight: 22 },
  actionLabel: { color: theme.colors.action, fontSize: 12 },
});
