import { Feather } from '@react-native-vector-icons/feather';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { MAX_RECORD_PHOTOS, type PhotoInput } from '@/features/photos/types';
import { RecordImage } from '@/features/photos/RecordImage';

interface Props {
  photos: PhotoInput[];
  disabled: boolean;
  onRemove: (id: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}

export function PhotoAttachments({ photos, disabled, onRemove, onMove }: Props) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  if (!photos.length) return null;
  return <View style={styles.container}>
    <View>
      <RecordImage key={photos[0].id} photo={photos[0]} label="대표 사진" style={styles.cover} />
      {photos.length === 1 && <Pressable accessibilityRole="button" accessibilityLabel="사진 제거" disabled={disabled}
        onPress={() => onRemove(photos[0].id)} style={styles.remove}><Feather name="x" size={18} color={theme.colors.ink} accessible={false} /></Pressable>}
    </View>
    <AppText variant="caption" style={styles.count}>사진 {photos.length} / {MAX_RECORD_PHOTOS}장{photos.length > 1 && ' · 첫 사진이 대표 사진이에요.'}</AppText>
    {photos.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
      {photos.map((photo, index) => <View key={photo.id} style={styles.item}>
        <RecordImage photo={photo} label={`${index + 1}번 사진`} style={styles.thumbnail} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}번 사진 제거`} disabled={disabled}
          onPress={() => onRemove(photo.id)} style={styles.remove}><Feather name="x" size={18} color={theme.colors.ink} accessible={false} /></Pressable>
        <View style={styles.order}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}번 사진 앞으로 이동`} disabled={disabled || index === 0}
            onPress={() => onMove(index, -1)} style={styles.move}><Feather name="chevron-left" size={18} color={disabled || index === 0 ? theme.colors.switchThumbDisabled : theme.colors.ink} accessible={false} /></Pressable>
          <AppText variant="caption">{index + 1}</AppText>
          <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}번 사진 뒤로 이동`} disabled={disabled || index === photos.length - 1}
            onPress={() => onMove(index, 1)} style={styles.move}><Feather name="chevron-right" size={18} color={disabled || index === photos.length - 1 ? theme.colors.switchThumbDisabled : theme.colors.ink} accessible={false} /></Pressable>
        </View>
      </View>)}
    </ScrollView>}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: { gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  cover: { width: '100%', height: 270 },
  count: { color: theme.colors.muted },
  list: { gap: 12 },
  item: { width: 128 },
  thumbnail: { width: 128, height: 128 },
  remove: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, borderRadius: 22, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  order: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  move: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
