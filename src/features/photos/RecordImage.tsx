import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import type { PhotoInput } from '@/features/photos/types';
import { getPhotoUri } from '@/features/photos/storage';

interface Props {
  photo: PhotoInput;
  label: string;
  style?: StyleProp<ViewStyle>;
  contain?: boolean;
}

export function RecordImage({ photo, label, style, contain = false }: Props) {
  const styles = useThemedStyles(createStyles);
  const [failed, setFailed] = useState(false);
  const uri = photo.sourceUri ?? getPhotoUri(photo);
  return <View style={[styles.frame, style]}>
    {!uri || failed ? <View style={styles.fallback}>
      <AppText variant="caption" style={styles.message}>사진을 불러오지 못했어요.</AppText>
    </View> : <Image accessibilityLabel={label} accessible source={{ uri }} style={styles.image}
      contentFit={contain ? 'contain' : 'cover'} recyclingKey={photo.id} onError={() => setFailed(true)} transition={100} />}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 3, backgroundColor: theme.colors.selection },
  image: { width: '100%', height: '100%' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.sm },
  message: { color: theme.colors.muted, textAlign: 'center' },
});
