import { Feather } from '@react-native-vector-icons/feather';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { useRouter, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import type { File } from 'expo-file-system';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { getRecord } from '@/features/records/repository';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { buildShareCard, hasCardContent, type CardOptions } from '@/features/sharing/card';
import { buildPlaceShareText } from '@/features/sharing/placeText';
import { ShareCard, type CardSize } from '@/features/sharing/ShareCard';
import { cleanupShareCards, keepShareCard, removeShareCard } from '@/features/sharing/files';

export default function ShareScreen() {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useCallback(() => getRecord(typeof id === 'string' ? id : ''), [id]);
  const { data: record, loading, failed, retry } = useRecordQuery(query);
  const [options, setOptions] = useState<CardOptions>({ photo: true, memo: true, place: false, address: false });
  const [readyKey, setReadyKey] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const [placeActionPending, setPlaceActionPending] = useState(false);
  const [placeFeedback, setPlaceFeedback] = useState<{ message: string; error?: boolean }>();
  const sharingRef = useRef(false);
  const cardSizeRef = useRef<CardSize | null>(null);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const content = record ? buildShareCard(record, options) : null;
  const placeText = content ? buildPlaceShareText(content) : null;
  const busy = sharing || placeActionPending;
  const previewKey = JSON.stringify([record, options, attempt]);
  const onReady = useCallback((ready: boolean, size: CardSize | null) => {
    cardSizeRef.current = size;
    setReadyKey(ready ? previewKey : '');
  }, [previewKey]);
  const onImageError = useCallback(() => setImageFailed(true), []);
  usePreventRemove(busy);
  const canShare = !loading && !failed && !!content && hasCardContent(content) && readyKey === previewKey && !imageFailed && !busy;

  function toggle(key: keyof CardOptions, value: boolean) {
    if (sharingRef.current) return;
    setOptions((current) => ({ ...current, [key]: value }));
    setImageFailed(false);
    setError('');
    setPlaceFeedback(undefined);
  }

  async function share() {
    if (sharingRef.current || !canShare || !cardRef.current || !cardSizeRef.current) return;
    sharingRef.current = true;
    setSharing(true);
    setError('');
    let captured: string | undefined;
    let file: File | undefined;
    try {
      if (Platform.OS === 'web' || !await Sharing.isAvailableAsync()) {
        setError('이 환경에서는 이미지 공유를 사용할 수 없어요. Android 앱에서 이용해주세요.');
        return;
      }
      cleanupShareCards();
      captured = await captureRef(cardRef, { format: 'png', result: 'tmpfile', width: 1080, height: Math.round(1080 * cardSizeRef.current.height / cardSizeRef.current.width) });
      file = await keepShareCard(captured);
      await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: '이 순간 공유하기' });
      // 공유창 종료와 수신 앱의 파일 읽기 완료는 다를 수 있어 성공·취소 캐시는 24시간 뒤 정리한다.
    } catch {
      if (file) removeShareCard(file);
      setError('공유 이미지를 준비하지 못했어요. 미리보기를 확인한 뒤 다시 시도해주세요.');
    } finally {
      if (captured) releaseCapture(captured);
      sharingRef.current = false;
      setSharing(false);
    }
  }

  async function sharePlace(action: 'copy' | 'share') {
    if (sharingRef.current || !placeText?.message) return;
    sharingRef.current = true;
    setPlaceActionPending(true);
    setPlaceFeedback(undefined);
    try {
      if (action === 'copy') {
        const copied = await Clipboard.setStringAsync(placeText.message);
        setPlaceFeedback(copied
          ? { message: '장소 정보를 복사했어요.' }
          : { message: '장소 정보를 복사하지 못했어요.', error: true });
      } else {
        await Share.share({ message: placeText.message }, { dialogTitle: '장소 정보 공유하기' });
      }
    } catch {
      setPlaceFeedback({ message: action === 'copy' ? '장소 정보를 복사하지 못했어요.' : '공유창을 열지 못했어요.', error: true });
    } finally {
      sharingRef.current = false;
      setPlaceActionPending(false);
    }
  }

  return <SafeAreaView style={styles.screen}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: !busy }} />
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}><Feather name="chevron-left" size={15} color={theme.colors.back} accessible={false} /><AppText style={styles.secondary}>돌아가기</AppText></Pressable>
      <AppText variant="title" style={styles.title}>이 순간을 나누어요.</AppText>
      {loading ? <RecordFeedback loading /> : failed ? <RecordFeedback message="기록을 불러오지 못했어요." onRetry={retry} /> : !record || !content ? <RecordFeedback message="기록을 찾을 수 없어요." /> : <>
        <AppText style={styles.description}>공개할 내용을 선택해주세요. 장소 텍스트에도 같은 장소 선택이 적용돼요.</AppText>
        <View style={styles.preview}><ShareCard key={previewKey} content={content} cardRef={cardRef} onReady={onReady} onImageError={onImageError} /></View>
        <AppText style={styles.description}>사진은 대표 사진 1장, 글은 최대 300자·10줄까지 담겨요. 긴 장소·주소도 카드에서 일부 생략될 수 있어요.</AppText>
        {([
          ['photo', '사진 포함', !!record.photos.length], ['memo', '글 포함', !!record.memo],
          ['place', '장소 이름 포함', !!record.place?.name], ['address', '주소 포함', !!record.place?.address],
        ] as const).map(([key, label, available]) => <View key={key} style={styles.option}>
          <AppText style={styles.optionLabel}>{label}{!available ? ' · 없음' : ''}</AppText>
          <Switch accessibilityLabel={label} disabled={!available || busy} value={available && options[key]} onValueChange={(value) => toggle(key, value)}
            thumbColor={!available ? theme.colors.switchThumbDisabled : options[key] ? theme.colors.olive : theme.colors.switchThumbOff}
            trackColor={{ false: available ? theme.colors.border : theme.colors.switchTrackDisabled, true: theme.colors.switchTrackOn }}
            ios_backgroundColor={available ? theme.colors.border : theme.colors.switchTrackDisabled} />
        </View>)}
        {!!(record.place?.name || record.place?.address) && <View style={styles.placeActions}>
          <AppText variant="title" style={styles.placeTitle}>장소 텍스트</AppText>
          {!!placeText?.mapLink && <AppText style={styles.placeHint}>공개한 주소의 Google Maps 검색 링크가 포함돼요.</AppText>}
          {!placeText?.message && <AppText style={styles.placeHint}>장소 이름이나 주소를 선택해주세요.</AppText>}
          <View style={styles.placeButtons}>
            <Pressable accessibilityRole="button" disabled={busy || !placeText?.message} onPress={() => void sharePlace('copy')}
              style={[styles.placeButton, (busy || !placeText?.message) && styles.disabled]}>
              <AppText style={styles.placeHint}>장소 복사</AppText>
            </Pressable>
            {Platform.OS !== 'web' && <Pressable accessibilityRole="button" disabled={busy || !placeText?.message} onPress={() => void sharePlace('share')}
              style={[styles.placeButton, (busy || !placeText?.message) && styles.disabled]}>
              <AppText style={styles.placeHint}>텍스트로 공유</AppText>
            </Pressable>}
          </View>
          {placeFeedback && <AppText accessibilityLiveRegion="polite" accessibilityRole={placeFeedback.error ? 'alert' : undefined}
            style={placeFeedback.error ? styles.error : styles.placeHint}>{placeFeedback.message}</AppText>}
        </View>}
        {!hasCardContent(content) && <AppText style={styles.description}>공유할 내용을 하나 이상 선택해주세요.</AppText>}
        {imageFailed && <View><AppText accessibilityRole="alert" style={styles.error}>사진을 불러오지 못했어요. 다시 불러오거나 사진을 제외해주세요.</AppText><Pressable accessibilityRole="button" onPress={() => { setImageFailed(false); setAttempt((value) => value + 1); }} style={styles.back}><AppText style={styles.secondary}>사진 다시 불러오기</AppText></Pressable></View>}
      </>}
    </ScrollView>
    <View style={styles.footer}>
      {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
      <Pressable accessibilityRole="button" accessibilityLabel="이미지로 공유하기" accessibilityState={{ disabled: !canShare, busy: sharing }} disabled={!canShare} onPress={() => void share()} style={[styles.share, !canShare && styles.disabled]}>
        {sharing ? <ActivityIndicator accessibilityLabel="공유 준비 중" color={theme.colors.onOlive} /> : <AppText style={styles.shareLabel}>이미지로 공유하기</AppText>}
      </Pressable>
    </View>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center', padding: theme.spacing.lg },
  back: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  secondary: { fontSize: 13, color: theme.colors.back },
  title: { fontSize: 25, color: theme.colors.ink, marginTop: 24, marginBottom: 16 },
  description: { fontSize: 12, lineHeight: 21, color: theme.colors.muted, marginBottom: 16 },
  preview: { borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.selection, padding: 8, borderRadius: 4, marginBottom: 16 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
  optionLabel: { flex: 1, color: theme.colors.ink, fontSize: 13 },
  placeActions: { borderTopWidth: 1, borderColor: theme.colors.border, marginTop: theme.spacing.md, paddingTop: theme.spacing.md, gap: theme.spacing.sm },
  placeTitle: { color: theme.colors.ink, fontSize: 18 },
  placeHint: { color: theme.colors.muted, fontSize: 13, lineHeight: 20 },
  placeButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  placeButton: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.button, padding: theme.spacing.sm },
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: theme.spacing.lg },
  error: { fontSize: 12, color: theme.colors.error, lineHeight: 22, marginBottom: 12 },
  share: { backgroundColor: theme.colors.olive, borderRadius: theme.radius.button, padding: 16, minHeight: 49, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  shareLabel: { color: theme.colors.onOlive, fontSize: 13 },
});
