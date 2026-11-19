import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { AppText } from '@/components/AppText';
import { lightTheme as theme } from '@/constants/theme';
import { getPhotoUri } from '@/features/photos/storage';
import type { ShareCardContent } from '@/features/sharing/card';

export interface CardSize { width: number; height: number; }

export function ShareCard({ content, cardRef, onReady, onImageError }: {
  content: ShareCardContent;
  cardRef: RefObject<ComponentRef<typeof View> | null>;
  onReady: (ready: boolean, size: CardSize | null) => void;
  onImageError: () => void;
}) {
  const [size, setSize] = useState<CardSize | null>(null);
  const [imageReady, setImageReady] = useState(!content.photo);
  useEffect(() => { onReady(!!size && imageReady, size); }, [size, imageReady, onReady]);
  return <View ref={cardRef} collapsable={false} style={styles.card} onLayout={({ nativeEvent: { layout } }) => { if (layout.width > 0 && layout.height > 0) setSize({ width: layout.width, height: layout.height }); }}>
    <View style={styles.body}>
      <AppText allowFontScaling={false} variant="date" style={styles.date}>{content.date}</AppText>
      {/* 기록 화면과 같은 expo-image를 써서 HEIC·AVIF처럼 상세에서 보이는 사진이 카드에서만 실패하지 않게 한다.
          화면에 실제로 그려진 뒤(onDisplay)에만 캡처를 허용한다. */}
      {content.photo && <Image accessibilityLabel="공유할 대표 사진" accessible source={{ uri: getPhotoUri(content.photo) }} contentFit="cover" transition={0}
        onDisplay={() => setImageReady(true)} onError={() => { setImageReady(false); onImageError(); }} style={styles.photo} />}
      {!!content.memo && <AppText allowFontScaling={false} variant="body" numberOfLines={10} ellipsizeMode="tail" style={[styles.memo, !content.photo && styles.textOnly]}>{content.memo}</AppText>}
      {!!content.place && <View style={styles.placeRow}><Feather name="map-pin" size={13} color={theme.colors.action} allowFontScaling={false} accessible={false} /><AppText allowFontScaling={false} numberOfLines={3} style={styles.place}>{content.place}</AppText></View>}
      {!!content.address && <AppText allowFontScaling={false} numberOfLines={4} style={styles.address}>{content.address}</AppText>}
    </View>
    <View style={styles.brandRow}><View style={styles.rule} /><AppText allowFontScaling={false} variant="brand" style={styles.brand}>사이.</AppText></View>
  </View>;
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 360, alignSelf: 'center', backgroundColor: theme.colors.paper, padding: 24, minHeight: 330 },
  body: { flexGrow: 1 },
  date: { fontSize: 12, letterSpacing: 1, color: theme.colors.date, marginBottom: 22 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 3, marginBottom: 22 },
  memo: { color: theme.colors.ink, fontSize: 16, lineHeight: 29, marginBottom: 20 },
  textOnly: { fontSize: 20, lineHeight: 36, marginVertical: 22 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, marginBottom: 6 },
  place: { flexShrink: 1, fontSize: 12, lineHeight: 21, color: theme.colors.action },
  address: { fontSize: 12, lineHeight: 19, color: theme.colors.muted, marginBottom: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 24 },
  rule: { flex: 1, height: 1, backgroundColor: theme.colors.border },
  brand: { color: theme.colors.olive, fontSize: 22 },
});
