import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import type { File } from 'expo-file-system';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { getRecord } from '@/features/records/repository';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { buildShareCard, hasCardContent, type CardOptions } from '@/features/sharing/card';
import { ShareCard, type CardSize } from '@/features/sharing/ShareCard';
import { cleanupShareCards, keepShareCard, removeShareCard } from '@/features/sharing/files';

export default function ShareScreen() {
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
  const sharingRef = useRef(false);
  const cardSizeRef = useRef<CardSize | null>(null);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const content = record ? buildShareCard(record, options) : null;
  const previewKey = JSON.stringify([record, options, attempt]);
  const onReady = useCallback((ready: boolean, size: CardSize | null) => {
    cardSizeRef.current = size;
    setReadyKey(ready ? previewKey : '');
  }, [previewKey]);
  const onImageError = useCallback(() => setImageFailed(true), []);
  usePreventRemove(sharing);
  const canShare = !loading && !failed && !!content && hasCardContent(content) && readyKey === previewKey && !imageFailed && !sharing;

  function toggle(key: keyof CardOptions, value: boolean) {
    if (sharingRef.current) return;
    setOptions((current) => ({ ...current, [key]: value }));
    setImageFailed(false);
    setError('');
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

  return <SafeAreaView style={styles.screen}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: !sharing }} />
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" disabled={sharing} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}><AppText style={styles.secondary}>‹ 돌아가기</AppText></Pressable>
      <AppText variant="title" style={styles.title}>이 순간을 나누어요.</AppText>
      {loading ? <RecordFeedback loading /> : failed ? <RecordFeedback message="기록을 불러오지 못했어요." onRetry={retry} /> : !record || !content ? <RecordFeedback message="기록을 찾을 수 없어요." /> : <>
        <AppText style={styles.description}>카드에 담을 내용만 선택해주세요. 원본 기록은 그대로예요.</AppText>
        <View style={styles.preview}><ShareCard key={previewKey} content={content} cardRef={cardRef} onReady={onReady} onImageError={onImageError} /></View>
        <AppText style={styles.description}>사진은 대표 사진 1장, 글은 최대 300자·10줄까지 담겨요. 긴 장소·주소도 카드에서 일부 생략될 수 있어요.</AppText>
        {([
          ['photo', '사진 포함', !!record.photos.length], ['memo', '글 포함', !!record.memo],
          ['place', '장소 이름 포함', !!record.place?.name], ['address', '주소 포함', !!record.place?.address],
        ] as const).map(([key, label, available]) => <View key={key} style={styles.option}>
          <AppText style={styles.optionLabel}>{label}{!available ? ' · 없음' : ''}</AppText>
          <Switch accessibilityLabel={label} disabled={!available || sharing} value={available && options[key]} onValueChange={(value) => toggle(key, value)}
            thumbColor={available && options[key] ? theme.colors.olive : theme.colors.switchThumbOff}
            trackColor={{ false: theme.colors.border, true: theme.colors.switchTrackOn }} ios_backgroundColor={theme.colors.border} />
        </View>)}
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
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  secondary: { fontSize: 13, color: theme.colors.back },
  title: { fontSize: 25, color: theme.colors.ink, marginTop: 24, marginBottom: 16 },
  description: { fontSize: 11, lineHeight: 21, color: theme.colors.muted, marginBottom: 16 },
  preview: { borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.selection, padding: 8, borderRadius: 4, marginBottom: 16 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
  optionLabel: { flex: 1, color: theme.colors.ink, fontSize: 13 },
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: theme.spacing.lg },
  error: { fontSize: 12, color: theme.colors.error, lineHeight: 22, marginBottom: 12 },
  share: { backgroundColor: theme.colors.olive, borderRadius: theme.radius.button, padding: 16, minHeight: 49, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  shareLabel: { color: theme.colors.onOlive, fontSize: 13 },
});
