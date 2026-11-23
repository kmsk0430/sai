import { Feather } from '@react-native-vector-icons/feather';
import { useDialog } from '@/components/DialogProvider';
import { PlaceForm } from '@/features/places/PlaceForm';
import { placeLabel } from '@/features/places/place';
import { useEffect, useRef, useState } from 'react';
import { Camera } from 'expo-camera';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { ActivityIndicator, Linking, KeyboardAvoidingView, Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter, Stack, usePreventRemove } from 'expo-router';
import { Screen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { RecordHeader } from '@/features/records/components/RecordHeader';
import { formatTime, selectRecordDay } from '@/features/records/format';
import { useTypography } from '@/features/settings/TypographyProvider';
import { createRecord, FutureRecordDateError, RecordNotFoundError, updateRecord } from '@/features/records/repository';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { pickPhotos } from '@/features/photos/picker';
import { PhotoAttachments } from '@/features/photos/PhotoAttachments';
import { CameraCapture } from '@/features/photos/CameraCapture';
import { configureCaptureLocation } from '@/features/photos/captureLocation';
import { removeTemporaryPhoto } from '@/features/photos/storage';
import { findRecentPhoto, readCurrentCoordinates } from '@/features/photos/recentPhotoLocation';
import { saveCapturedPhoto, supportsGallerySave } from '@/features/photos/gallerySave';
import { loadCameraGallerySave, loadCaptureLocation, loadRecentPhotoLocation, saveRecentPhotoLocation } from '@/features/settings/repository';
import { usePhotoPlace } from '@/features/places/usePhotoPlace';
import type { MomentRecord } from '@/features/records/types';
import { withExternalFlow } from '@/features/lock/externalFlow';

export function RecordEditor({ record, startWithCamera = false }: { record?: MomentRecord; startWithCamera?: boolean }) {
  const showDialog = useDialog();
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { theme, colorScheme } = useTheme();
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
  const [datePicker, setDatePicker] = useState<{ mode: 'date' | 'time'; openedAt: Date } | null>(null);
  const [dateError, setDateError] = useState('');
  const [dateAdjusted, setDateAdjusted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [camera, setCamera] = useState<{ saveLocation: boolean; saveToGallery: boolean } | null>(null);
  const [captureNotice, setCaptureNotice] = useState('');
  const capturedFiles = useRef(new Set<string>());
  const removedPhotos = useRef(new Set<string>());
  const { place, changePlace, photosAdded, photoRemoved, acceptsPhotoLocation, pause: pauseAddress, retry: retryAddress, canRetry, notice: addressNotice, looking } = usePhotoPlace(record?.place);
  const displayedAt = manualAt ?? record?.occurredAt ?? startedAt.toISOString();
  const displayDate = new Date(displayedAt);
  const hasChanges = JSON.stringify(place) !== JSON.stringify(record?.place) || (manualAt !== null && displayedAt !== (record?.occurredAt ?? startedAt.toISOString())) || memo !== (record?.memo ?? '') || photos.map((photo) => photo.id).join(',') !== (record?.photos ?? []).map((photo) => photo.id).join(',');
  const busy = saving || picking;
  const canSave = (!!memo.trim() || photos.length > 0) && (!record || hasChanges) && !busy;
  useEffect(() => {
    const files = capturedFiles.current;
    return () => { for (const uri of files) removeTemporaryPhoto(uri); };
  }, []);
  const disablePrevention = usePreventRemove(!finished && (hasChanges || busy), ({ repeat }) => {
    if (savingRef.current || pickingRef.current) return;
    const discard = () => { setFinished(true); repeat(); };
    showDialog('작성 중인 글에서 나갈까요?', '지금 나가면 작성한 내용이 저장되지 않아요.', [
      { text: '계속 작성', style: 'cancel' },
      { text: '저장하지 않고 나가기', style: 'destructive', onPress: discard },
    ]);
  });

  async function save() {
    if (savingRef.current || pickingRef.current) return;
    if (!memo.trim() && !photos.length) {
      setError('사진이나 한마디를 남겨주세요.');
      return;
    }
    savingRef.current = true;
    pauseAddress();
    setSaving(true);
    setError('');
    try {
      const input = { memo, photos, occurredAt: displayedAt, place: place ?? null };
      const id = record ? await updateRecord(record.id, input) : await createRecord(input);
      setFinished(true);
      disablePrevention();
      if (record) router.dismissTo({ pathname: '/records/[id]', params: { id } });
      else if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (error) {
      if (error instanceof FutureRecordDateError) setDateError(error.message);
      else setError(error instanceof RecordNotFoundError ? '기록이 삭제되어 수정할 수 없어요. 입력한 글을 복사한 뒤 내 기록으로 돌아가주세요.' : '기록을 저장하지 못했어요. 작성한 내용은 그대로 있으니 다시 시도해주세요.');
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
      const { photos: picked, suggestLocationSetting } = await pickPhotos(photos.length);
      setPhotos((current) => [...current, ...picked].slice(0, MAX_RECORD_PHOTOS));
      photosAdded(picked);
      const settingHint = suggestLocationSetting ? '갤러리 사진의 위치는 설정 → 앱 설정 → 갤러리 사진 위치 읽기에서 켤 수 있어요.'
        : picked.length && !picked.some((photo) => photo.coordinates) && acceptsPhotoLocation() ? '이 사진에는 위치 정보가 없어요. 사이에서 촬영하면 장소가 함께 남아요.' : '';
      setCaptureNotice(settingHint);
      // 위치 없는 사진이 방금 찍은 것이면 지금 위치를 남길 수 있다. 이미 장소가 정해진 기록에는 묻지 않는다.
      const recent = Platform.OS !== 'web' && acceptsPhotoLocation() ? findRecentPhoto(picked) : undefined;
      const mode = recent ? await loadRecentPhotoLocation().catch(() => 'off' as const) : 'off';
      if (recent && mode === 'auto') void attachCurrentLocation(recent, false);
      else if (recent && mode === 'ask') showDialog('지금 위치를 장소로 남길까요?', '방금 찍은 사진인데 사진에 위치 정보가 없어요. 지금 계신 곳의 주소를 대신 남길 수 있어요.', [
        { text: '지금 위치 남기기', onPress: () => void attachCurrentLocation(recent, true) },
        { text: '앞으로 묻지 않고 남기기', onPress: () => { void saveRecentPhotoLocation('auto').catch(() => {}); void attachCurrentLocation(recent, true); } },
        { text: '남기지 않기', style: 'cancel' },
      ]);
    } catch {
      setError('사진을 가져오지 못했어요. 글은 그대로 남아 있으니 다시 시도해주세요.');
    } finally {
      pickingRef.current = false;
      setPicking(false);
    }
  }

  /** 위치 확인은 몇 초 걸릴 수 있어 저장을 막지 않는다. 그사이 사진이 빠졌거나 장소가 정해졌으면 붙이지 않는다. */
  async function attachCurrentLocation(photo: PhotoInput, askPermission: boolean) {
    setCaptureNotice('지금 위치를 확인하고 있어요. 기다리지 않고 저장해도 괜찮아요.');
    const result = await readCurrentCoordinates(askPermission);
    if (savingRef.current || removedPhotos.current.has(photo.id) || !acceptsPhotoLocation()) { setCaptureNotice(''); return; }
    if (result.status !== 'found') {
      setCaptureNotice(result.status === 'permission' ? '위치 권한이 없어 지금 위치를 남기지 못했어요. 장소는 직접 입력할 수 있어요.' : '지금 위치를 확인하지 못했어요. 장소는 직접 입력할 수 있어요.');
      return;
    }
    const located = { ...photo, coordinates: result.coordinates };
    setPhotos((current) => current.map((item) => item.id === photo.id ? located : item));
    photosAdded([located]);
    setCaptureNotice('방금 찍은 사진이라 지금 위치를 함께 남겼어요. 장소는 바꾸거나 지울 수 있어요.');
  }

  async function openCamera() {
    if (savingRef.current || pickingRef.current || photos.length >= MAX_RECORD_PHOTOS) return;
    if (Platform.OS === 'web') { setError('사진 촬영은 Android·iOS 앱에서 사용할 수 있어요.'); return; }
    pickingRef.current = true; setPicking(true); setError(''); setCaptureNotice(''); Keyboard.dismiss();
    let opened = false;
    try {
      let permission = await Camera.getCameraPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) permission = await withExternalFlow(() => Camera.requestCameraPermissionsAsync());
      if (!permission.granted) {
        setError('촬영하려면 카메라 권한이 필요해요. 갤러리에서 사진을 추가할 수도 있어요.');
        if (!permission.canAskAgain) showDialog('카메라 권한을 허용해주세요', '휴대폰의 앱 설정에서 카메라 권한을 켠 뒤 다시 촬영해주세요.', [
          { text: '취소', style: 'cancel' },
          { text: '앱 설정 열기', onPress: () => { void Linking.openSettings().catch(() => setError('앱 설정을 열지 못했어요. 휴대폰 설정에서 사이의 카메라 권한을 변경해주세요.')); } },
        ]);
        return;
      }
      const enabled = await loadCaptureLocation() ?? false;
      let saveLocation = false;
      if (enabled) {
        // 위치 권한이나 저장 서비스의 실패가 촬영까지 막지 않도록 분리한다.
        try {
          saveLocation = await configureCaptureLocation(true);
          if (!saveLocation) setCaptureNotice('위치 권한이 없어 사진만 촬영해요. 위치 저장은 설정에서 다시 켤 수 있어요.');
        } catch { setCaptureNotice('위치를 준비하지 못해 사진만 촬영해요.'); }
      }
      const saveToGallery = supportsGallerySave && await loadCameraGallerySave().catch(() => false);
      setCamera({ saveLocation, saveToGallery }); opened = true;
    } catch { setError('카메라를 준비하지 못했어요. 다시 시도하거나 갤러리에서 추가해주세요.'); }
    finally { if (!opened) { pickingRef.current = false; setPicking(false); } }
  }

  // 홈의 바로 촬영으로 들어온 경우 화면이 뜨자마자 카메라를 연다. 권한 확인이 비동기라 첫 렌더링 뒤에 시작한다.
  const cameraStarted = useRef(false);
  useEffect(() => {
    if (!startWithCamera || cameraStarted.current) return;
    cameraStarted.current = true;
    void openCamera();
  });

  function closeCamera() {
    setCamera(null); pickingRef.current = false; setPicking(false);
  }

  function photoCaptured(photo: PhotoInput) {
    if (photo.sourceUri) capturedFiles.current.add(photo.sourceUri);
    setPhotos((current) => [...current, photo].slice(0, MAX_RECORD_PHOTOS));
    photosAdded([photo]);
    if (camera?.saveLocation && !photo.coordinates) setCaptureNotice('촬영 위치를 받지 못해 사진만 추가했어요. 장소는 직접 입력할 수 있어요.');
    // 기록을 저장하지 않고 나가도 찍은 사진은 갤러리에 남는다. 실패는 기록 작성을 막지 않고 알리기만 한다.
    if (camera?.saveToGallery && photo.sourceUri) void saveCapturedPhoto(photo.sourceUri).then((saved) => {
      if (!saved) setCaptureNotice('사진을 갤러리에 저장하지 못했어요. 기록에는 그대로 추가됐어요.');
    });
    closeCamera();
  }

  function openDatePicker(mode: 'date' | 'time') {
    if (savingRef.current || pickingRef.current) return;
    Keyboard.dismiss();
    setDatePicker({ mode, openedAt: new Date() });
  }

  function removePhoto(id: string) {
    if (savingRef.current || pickingRef.current) return;
    setPhotos((current) => current.filter((photo) => photo.id !== id));
    photoRemoved(id);
    removedPhotos.current.add(id);
    const photo = photos.find((item) => item.id === id);
    if (photo?.sourceUri && capturedFiles.current.has(photo.sourceUri)) {
      removeTemporaryPhoto(photo.sourceUri); capturedFiles.current.delete(photo.sourceUri);
    }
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
    <Screen>
      {camera && <CameraCapture saveLocation={camera.saveLocation} saveToGallery={camera.saveToGallery} onCapture={photoCaptured} onCancel={closeCamera} />}
      {editingPlace && <PlaceForm place={place} onCancel={() => setEditingPlace(false)} onApply={(next) => { changePlace(next); setEditingPlace(false); setError(''); }} />}
      <Stack.Screen options={{ headerShown: false, gestureEnabled: !busy }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
        <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <RecordHeader saving={busy} editing={!!record} />
          <AppText variant="title" style={styles.title}>{record ? '남긴 순간을 다듬어볼까요.' : photos.length ? '사진 한 장도, 나의 하루.' : '지금 떠오른 한마디.'}</AppText>
          <View style={styles.dateControls}>
            <Pressable accessibilityRole="button" accessibilityLabel="기록 날짜 변경" disabled={busy} onPress={() => openDatePicker('date')} style={[styles.dateButton, styles.dateChoice]}>
              <AppText style={styles.meta}>{displayDate.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</AppText><Feather name="chevron-down" size={14} color={theme.colors.metadata} accessible={false} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="기록 시간 변경" disabled={busy} onPress={() => openDatePicker('time')} style={[styles.dateButton, styles.dateChoice]}>
              <AppText style={styles.meta}>{formatTime(displayedAt)}</AppText><Feather name="chevron-down" size={14} color={theme.colors.metadata} accessible={false} />
            </Pressable>
          </View>
          {datePicker && <View>
            <DateTimePicker value={datePicker.mode === 'date' && displayDate > datePicker.openedAt ? datePicker.openedAt : displayDate}
              maximumDate={datePicker.mode === 'date' ? datePicker.openedAt : undefined} mode={datePicker.mode} presentation="dialog" disabled={busy} is24Hour accentColor={theme.colors.olive} themeVariant={colorScheme}
              positiveButton={{ label: '확인' }} negativeButton={{ label: '취소' }}
              onDismiss={() => setDatePicker(null)}
              onValueChange={(_, selected) => {
                if (savingRef.current || pickingRef.current) return;
                const now = new Date();
                const { date: next, adjusted } = datePicker.mode === 'date'
                  ? selectRecordDay(displayDate, selected, now)
                  : { date: new Date(displayedAt), adjusted: false };
                if (datePicker.mode === 'time') next.setHours(selected.getHours(), selected.getMinutes());
                if (Platform.OS === 'android') setDatePicker(null);
                if (next.getTime() !== displayDate.getTime() && next > now) {
                  setDateError(new FutureRecordDateError().message);
                  return;
                }
                setDateError('');
                if (next.getTime() !== displayDate.getTime()) {
                  setDateAdjusted(adjusted);
                  setManualAt(next.toISOString());
                }
                setError('');
              }} />
            {Platform.OS !== 'android' && <Pressable accessibilityRole="button" onPress={() => setDatePicker(null)} style={styles.dateButton}><AppText style={styles.meta}>선택 완료</AppText></Pressable>}
          </View>}
          {dateError ? <AppText accessibilityRole="alert" style={styles.dateError}>{dateError}</AppText> : manualAt && <AppText variant="caption" accessibilityLiveRegion="polite" style={styles.captureHint}>{dateAdjusted ? '오늘 날짜를 선택해 시간을 현재 시각으로 맞췄어요.' : '직접 선택한 날짜와 시간으로 남겨요.'}</AppText>}
          {place && <View style={styles.placeRow}>
            <Feather name="map-pin" size={16} color={theme.colors.action} accessible={false} /><AppText style={styles.placeLabel}>{placeLabel(place)}</AppText>
            <Pressable accessibilityRole="button" accessibilityLabel="장소 제거" disabled={busy} onPress={() => { if (!savingRef.current && !pickingRef.current) changePlace(undefined); }} style={styles.dateButton}><AppText style={styles.attachLabel}>제거</AppText></Pressable>
          </View>}
          {looking && <AppText variant="caption" style={styles.captureHint}>사진 위치의 주소를 찾고 있어요. 기다리지 않고 저장해도 괜찮아요.</AppText>}
          {!!addressNotice && <AppText variant="caption" style={styles.captureHint}>{addressNotice}</AppText>}
          {canRetry && !busy && <Pressable accessibilityRole="button" onPress={retryAddress} style={styles.dateButton}><AppText style={styles.attachLabel}>사진 위치로 주소 찾기</AppText></Pressable>}
          <PhotoAttachments photos={photos} disabled={busy} onRemove={removePhoto} onMove={movePhoto} />
          {/* 사진·위치 안내는 사진 바로 아래에 둔다. 첨부 버튼 아래에서는 화면 밖으로 밀려 보이지 않았다. */}
          {!!captureNotice && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.captureHint}>{captureNotice}</AppText>}
          <TextInput accessibilityLabel="기록 내용" placeholder={photos.length ? '남기고 싶은 말이 있나요?' : '그냥 좀 피곤하다.\n그 정도만 남겨도 괜찮아요.'}
            placeholderTextColor={theme.colors.muted} value={memo} onChangeText={(value) => { setMemo(value); setError(''); }}
            multiline textAlignVertical="top" editable={!busy} keyboardAppearance={colorScheme} selectionColor={theme.colors.olive}
            style={[styles.input, photos.length > 0 && styles.photoInput, { fontFamily: fonts.reading }]} />
          <View style={styles.attachRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="직접 사진 촬영" accessibilityState={{ disabled: busy || photos.length >= MAX_RECORD_PHOTOS }}
              disabled={busy || photos.length >= MAX_RECORD_PHOTOS} onPress={() => void openCamera()} style={styles.attach}>
              <Feather name="camera" size={16} color={theme.colors.attachment} accessible={false} /><AppText style={styles.attachLabel}>촬영</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="사진 붙이기" accessibilityState={{ disabled: busy || photos.length >= MAX_RECORD_PHOTOS, busy: picking }} disabled={busy || photos.length >= MAX_RECORD_PHOTOS} onPress={() => void addPhotos()} style={styles.attach}>
              <Feather name="image" size={16} color={theme.colors.attachment} accessible={false} /><AppText style={styles.attachLabel}>{picking ? '사진 가져오는 중…' : `사진 ${photos.length ? '추가' : '붙이기'}`}</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={place ? "장소 변경" : "장소 추가"} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { Keyboard.dismiss(); setEditingPlace(true); }} style={styles.attach}><Feather name="map-pin" size={16} color={theme.colors.attachment} accessible={false} /><AppText style={styles.attachLabel}>{place ? "장소 변경" : "장소 추가"}</AppText></Pressable>
          </View>
        </ScrollView>
        {/* 입력 내용이 길어져도 저장 영역은 스크롤 밖에서 키보드 위에 유지한다. */}
        <View style={styles.footer}>
          <AppText style={styles.hint}>사진만 있어도, 한마디만 있어도 괜찮아요.</AppText>
          {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canSave, busy: saving }}
            disabled={!canSave} onPress={save} style={[styles.save, !canSave && styles.disabled]}>
            {saving ? <ActivityIndicator accessibilityLabel="저장 중" color={theme.colors.onOlive} /> : <AppText style={styles.saveLabel}>{record ? '수정한 내용 저장하기' : '이 순간 남기기'}</AppText>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.md },
  title: { color: theme.colors.ink, fontSize: 25, fontWeight: '400', letterSpacing: -1, marginTop: 16, marginBottom: 26 },
  dateControls: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, marginTop: 7, marginBottom: 4 },
  dateChoice: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, },
  dateButton: { minHeight: 44, justifyContent: 'center' },
  dateError: { fontSize: 12, color: theme.colors.error, lineHeight: 20, marginBottom: theme.spacing.sm },
  meta: { fontSize: 12, color: theme.colors.metadata },
  input: { minHeight: 330, color: theme.colors.ink, fontSize: 18, lineHeight: 34.2, paddingTop: 24, paddingBottom: 12, paddingHorizontal: 0 },
  photoInput: { minHeight: 135 },
  captureHint: { color: theme.colors.muted, marginBottom: theme.spacing.md },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.colors.selection, borderRadius: theme.radius.button, paddingHorizontal: 12, marginVertical: 8 },
  placeLabel: { flex: 1, fontSize: 12, lineHeight: 22, color: theme.colors.action },
  attachRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 14, paddingBottom: 30 },
  attach: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, borderWidth: 1, borderColor: theme.colors.attachmentBorder, borderRadius: theme.radius.pill, paddingVertical: 9, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  attachLabel: { color: theme.colors.attachment, fontSize: 12 },
  footer: { flexShrink: 0, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md, backgroundColor: theme.colors.paper },
  hint: { color: theme.colors.hint, fontSize: 12, textAlign: 'center' },
  error: { color: theme.colors.error, fontSize: 12, lineHeight: 20, textAlign: 'center', marginTop: 14 },
  save: { backgroundColor: theme.colors.olive, padding: 16, borderRadius: theme.radius.button, minHeight: 49, marginTop: theme.spacing.sm, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  saveLabel: { color: theme.colors.onOlive, fontSize: 13 },
});
