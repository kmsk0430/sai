import { PlaceForm } from '@/features/places/PlaceForm';
import { placeLabel } from '@/features/places/place';
import { useRef, useState } from 'react';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, Stack, usePreventRemove } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { theme } from '@/constants/theme';
import { RecordHeader } from '@/features/records/components/RecordHeader';
import { englishMonth, formatTime } from '@/features/records/format';
import { useTypography } from '@/features/settings/TypographyProvider';
import { createRecord, RecordNotFoundError, updateRecord } from '@/features/records/repository';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { pickPhotos } from '@/features/photos/picker';
import { PhotoAttachments } from '@/features/photos/PhotoAttachments';
import type { MomentRecord, RecordPlace } from '@/features/records/types';

export function RecordEditor({ record }: { record?: MomentRecord }) {
  const { fonts } = useTypography();
  const [editingPlace, setEditingPlace] = useState(false);
  const [memo, setMemo] = useState(record?.memo ?? '');
  const [photos, setPhotos] = useState<PhotoInput[]>(record?.photos ?? []);
  const [picking, setPicking] = useState(false);
  const pickingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const [startedAt] = useState(() => record ? new Date(record.occurredAt) : new Date());
  const [manualAt, setManualAt] = useState<string | null>(null);
  const [datePickerMode, setDatePickerMode] = useState<'date' | 'time' | null>(null);
  const [finished, setFinished] = useState(false);
  // 장소는 직접 입력만 지원한다. 사진 위치로 주소를 찾던 구현은 docs/archive/photo-location에 보관했다.
  const [place, changePlace] = useState<RecordPlace | undefined>(record?.place);
  const displayedAt = manualAt ?? record?.occurredAt ?? photos.find((photo) => photo.capturedAt)?.capturedAt ?? startedAt.toISOString();
  const displayDate = new Date(displayedAt);
  const hasChanges = JSON.stringify(place) !== JSON.stringify(record?.place) || (manualAt !== null && displayedAt !== (record?.occurredAt ?? startedAt.toISOString())) || memo !== (record?.memo ?? '') || photos.map((photo) => photo.id).join(',') !== (record?.photos ?? []).map((photo) => photo.id).join(',');
  const busy = saving || picking;
  const canSave = (!!memo.trim() || photos.length > 0) && (!record || hasChanges) && !busy;
  const disablePrevention = usePreventRemove(!finished && (hasChanges || busy), ({ repeat }) => {
    if (savingRef.current || pickingRef.current) return;
    const discard = () => { setFinished(true); repeat(); };
    if (Platform.OS === 'web') {
      if (window.confirm('저장하지 않은 내용을 버리고 돌아갈까요?')) discard();
      return;
    }
    Alert.alert('변경 내용을 버릴까요?', '저장하지 않은 내용은 사라져요.', [
      { text: '계속 쓰기', style: 'cancel' },
      { text: '버리고 돌아가기', style: 'destructive', onPress: discard },
    ]);
  });

  async function save() {
    if (savingRef.current || pickingRef.current) return;
    if (!memo.trim() && !photos.length) {
      setError('사진이나 한마디를 남겨주세요.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const input = { memo, photos, occurredAt: displayedAt, place: place ?? null };
      const id = record ? await updateRecord(record.id, input) : await createRecord(input);
      setFinished(true);
      disablePrevention();
      if (record) router.dismissTo({ pathname: '/records/[id]', params: { id } });
      else router.dismissTo('/');
    } catch (error) {
      setError(error instanceof RecordNotFoundError ? '기록이 삭제되어 수정할 수 없어요. 입력한 글을 복사한 뒤 내 기록으로 돌아가주세요.' : '기록을 저장하지 못했어요. 작성한 내용은 그대로 있으니 다시 시도해주세요.');
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function addPhotos() {
    if (savingRef.current || pickingRef.current) return;
    pickingRef.current = true;
    setPicking(true);
    setError('');
    Keyboard.dismiss();
    try {
      const picked = await pickPhotos(photos.length);
      setPhotos((current) => [...current, ...picked].slice(0, MAX_RECORD_PHOTOS));
    } catch {
      setError('사진을 가져오지 못했어요. 글은 그대로 남아 있으니 다시 시도해주세요.');
    } finally {
      pickingRef.current = false;
      setPicking(false);
    }
  }

  function openDatePicker(mode: 'date' | 'time') {
    if (savingRef.current || pickingRef.current) return;
    Keyboard.dismiss();
    setDatePickerMode(mode);
  }

  function removePhoto(id: string) {
    if (savingRef.current || pickingRef.current) return;
    setPhotos((current) => current.filter((photo) => photo.id !== id));
    setError('');
  }

  function movePhoto(index: number, direction: -1 | 1) {
    if (savingRef.current || pickingRef.current) return;
    setPhotos((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return (
    <SafeAreaView style={styles.screen}>
      {editingPlace && <PlaceForm place={place} onCancel={() => setEditingPlace(false)} onApply={(next) => { changePlace(next); setEditingPlace(false); setError(''); }} />}
      <Stack.Screen options={{ headerShown: false, gestureEnabled: !busy }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
        <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <RecordHeader saving={busy} editing={!!record} />
          <AppText variant="date" style={styles.date}>{englishMonth(displayedAt)} {displayDate.getDate()}, {displayDate.getFullYear()}</AppText>
          <AppText variant="title" style={styles.title}>{record ? '남긴 순간을 다듬어볼까요.' : photos.length ? '사진 한 장도, 나의 하루.' : '지금 떠오른 한마디.'}</AppText>
          <View style={styles.dateControls}>
            <Pressable accessibilityRole="button" accessibilityLabel="기록 날짜 변경" disabled={busy} onPress={() => openDatePicker('date')} style={styles.dateButton}>
              <AppText style={styles.meta}>{displayDate.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })} ⌄</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="기록 시간 변경" disabled={busy} onPress={() => openDatePicker('time')} style={styles.dateButton}>
              <AppText style={styles.meta}>{formatTime(displayedAt)} ⌄</AppText>
            </Pressable>
          </View>
          {datePickerMode && <View>
            <DateTimePicker value={displayDate} mode={datePickerMode} presentation="dialog" disabled={busy} is24Hour accentColor={theme.colors.olive}
              positiveButton={{ label: '확인' }} negativeButton={{ label: '취소' }}
              onDismiss={() => setDatePickerMode(null)}
              onValueChange={(_, selected) => {
                if (savingRef.current || pickingRef.current) return;
                // 날짜 선택은 시간을, 시간 선택은 날짜를 그대로 보존한다.
                const next = new Date(displayedAt);
                if (datePickerMode === 'date') next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
                else next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
                setManualAt(next.toISOString());
                setError('');
                if (Platform.OS === 'android') setDatePickerMode(null);
              }} />
            {Platform.OS !== 'android' && <Pressable accessibilityRole="button" onPress={() => setDatePickerMode(null)} style={styles.dateButton}><AppText style={styles.meta}>선택 완료</AppText></Pressable>}
          </View>}
          {manualAt ? <AppText variant="caption" style={styles.captureHint}>직접 선택한 날짜와 시간으로 남겨요.</AppText>
            : !record && photos.some((photo) => photo.capturedAt) && <AppText variant="caption" style={styles.captureHint}>첫 촬영 정보가 있는 사진의 시각으로 남겨요.</AppText>}
          {place && <View style={styles.placeRow}>
            <AppText style={styles.placeLabel}>⌖ {placeLabel(place)}</AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="장소 제거" disabled={busy} onPress={() => { if (!savingRef.current && !pickingRef.current) changePlace(undefined); }} style={styles.dateButton}><AppText style={styles.attachLabel}>제거</AppText></Pressable>
          </View>}
          <PhotoAttachments photos={photos} disabled={busy} onRemove={removePhoto} onMove={movePhoto} />
          <TextInput accessibilityLabel="기록 내용" placeholder={photos.length ? '남기고 싶은 말이 있나요?' : '그냥 좀 피곤하다.\n그 정도만 남겨도 괜찮아요.'}
            placeholderTextColor={theme.colors.muted} value={memo} onChangeText={(value) => { setMemo(value); setError(''); }}
            multiline textAlignVertical="top" editable={!busy} style={[styles.input, photos.length > 0 && styles.photoInput, { fontFamily: fonts.reading }]} />
          <View style={styles.attachRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="사진 붙이기" accessibilityState={{ disabled: busy || photos.length >= MAX_RECORD_PHOTOS, busy: picking }} disabled={busy || photos.length >= MAX_RECORD_PHOTOS} onPress={() => void addPhotos()} style={styles.attach}>
              <AppText style={styles.attachLabel}>{picking ? '사진 가져오는 중…' : `▧  사진 ${photos.length ? '추가' : '붙이기'}`}</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={place ? "장소 변경" : "장소 추가"} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { Keyboard.dismiss(); setEditingPlace(true); }} style={styles.attach}><AppText style={styles.attachLabel}>⌖ {place ? "장소 변경" : "장소 추가"}</AppText></Pressable>
          </View>
        </ScrollView>
        {/* 입력 내용이 길어져도 저장 영역은 스크롤 밖에서 키보드 위에 유지한다. */}
        <View style={styles.footer}>
          <AppText style={styles.hint}>사진만 있어도, 한마디만 있어도 괜찮아요.</AppText>
          {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canSave, busy: saving }}
            disabled={!canSave} onPress={save} style={[styles.save, !canSave && styles.disabled]}>
            {saving ? <ActivityIndicator accessibilityLabel="저장 중" color={theme.colors.paper} /> : <AppText style={styles.saveLabel}>{record ? '수정한 내용 저장하기' : '이 순간 남기기'}</AppText>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  flex: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.md },
  date: { color: theme.colors.dateLabel, fontSize: 10, letterSpacing: 2, marginTop: 34 },
  title: { color: theme.colors.ink, fontSize: 25, fontWeight: '400', letterSpacing: -1, marginTop: 16, marginBottom: 26 },
  dateControls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, marginTop: 7, marginBottom: 4 },
  dateButton: { minHeight: 44, justifyContent: 'center' },
  meta: { fontSize: 11, color: theme.colors.metadata },
  input: { minHeight: 330, color: theme.colors.ink, fontSize: 18, lineHeight: 34.2, paddingTop: 24, paddingBottom: 12, paddingHorizontal: 0 },
  photoInput: { minHeight: 135 },
  captureHint: { color: theme.colors.muted, marginBottom: theme.spacing.md },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.colors.selection, borderRadius: theme.radius.button, paddingHorizontal: 12, marginVertical: 8 },
  placeLabel: { flex: 1, fontSize: 11, lineHeight: 22, color: theme.colors.action },
  attachRow: { flexDirection: 'row', gap: 10, paddingTop: 14, paddingBottom: 30 },
  attach: { borderWidth: 1, borderColor: theme.colors.attachmentBorder, borderRadius: theme.radius.pill, paddingVertical: 9, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  attachLabel: { color: theme.colors.attachment, fontSize: 11 },
  footer: { flexShrink: 0, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md, backgroundColor: theme.colors.paper },
  hint: { color: theme.colors.hint, fontSize: 10, textAlign: 'center' },
  error: { color: theme.colors.error, fontSize: 11, lineHeight: 20, textAlign: 'center', marginTop: 14 },
  save: { backgroundColor: theme.colors.olive, padding: 16, borderRadius: theme.radius.button, minHeight: 49, marginTop: theme.spacing.sm, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  saveLabel: { color: theme.colors.white, fontSize: 13 },
});
