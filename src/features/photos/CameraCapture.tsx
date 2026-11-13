import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, type CameraType } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { makePhotoInput } from '@/features/photos/input';
import { createCaptureLocationSession } from '@/features/photos/captureLocation';
import { removeTemporaryPhoto } from '@/features/photos/storage';
import type { PhotoInput } from '@/features/photos/types';

export function CameraCapture({ saveLocation, onCapture, onCancel }: {
  saveLocation: boolean;
  onCapture: (photo: PhotoInput) => void;
  onCancel: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const camera = useRef<CameraView>(null);
  const location = useRef<ReturnType<typeof createCaptureLocationSession> | null>(null);
  const mounted = useRef(true);
  const taking = useRef(false);
  const activeRef = useRef(AppState.currentState === 'active');
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<CameraType>('back');
  const [error, setError] = useState('');

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', (state) => {
      activeRef.current = state === 'active';
      if (!activeRef.current) { location.current?.stop(); setReady(false); }
      setActive(activeRef.current);
    });
    return () => { mounted.current = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!saveLocation || !active) return;
    const session = createCaptureLocationSession();
    location.current = session;
    return () => { session.stop(); location.current = null; };
  }, [saveLocation, active]);

  async function takePhoto() {
    if (!camera.current || !ready || taking.current || !activeRef.current) return;
    taking.current = true; setBusy(true); setError('');
    const shutterAt = Date.now();
    const coordinates = location.current?.read(shutterAt);
    let uri: string | undefined;
    try {
      const picture = await camera.current.takePictureAsync({ quality: 0.9, exif: false });
      uri = picture.uri;
      const point = await coordinates;
      if (!mounted.current || !activeRef.current) { removeTemporaryPhoto(uri); return; }
      onCapture({ ...makePhotoInput({ uri, width: picture.width, height: picture.height, mimeType: 'image/jpeg' }),
        capturedAt: new Date(shutterAt).toISOString(), coordinates: point });
    } catch {
      if (uri) removeTemporaryPhoto(uri);
      if (mounted.current) setError('사진을 촬영하지 못했어요. 다시 시도해주세요.');
    } finally {
      taking.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <Modal visible animationType="slide" onRequestClose={onCancel}>
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onCancel} style={styles.button}><AppText style={styles.secondary}>촬영 닫기</AppText></Pressable>
        <AppText variant="caption">지금의 순간 남기기</AppText>
      </View>
      <View style={styles.preview}>
        {active && <CameraView ref={camera} facing={facing} mode="picture" style={StyleSheet.absoluteFill}
          onCameraReady={() => setReady(true)} onMountError={() => { setReady(false); setError('카메라를 준비하지 못했어요. 닫은 뒤 다시 시도해주세요.'); }} />}
      </View>
      <View style={styles.footer}>
        <AppText variant="caption" style={styles.hint}>{saveLocation ? '촬영 당시 위치도 함께 남겨요.' : '위치 없이 사진만 남겨요.'}</AppText>
        {!!error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
        <View style={styles.controls}>
          <View style={styles.spacer} />
          <Pressable accessibilityRole="button" accessibilityLabel="사진 촬영" accessibilityState={{ disabled: busy || !ready, busy }}
            disabled={busy || !ready} onPress={() => void takePhoto()} style={[styles.shutter, (busy || !ready) && styles.disabled]}>
            {busy ? <ActivityIndicator color={theme.colors.onOlive} /> : <View style={styles.shutterCenter} />}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="전면·후면 카메라 전환" disabled={busy || !ready}
            onPress={() => { setReady(false); setFacing((current) => current === 'back' ? 'front' : 'back'); }} style={styles.button}>
            <AppText style={styles.secondary}>전환</AppText>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  </Modal>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  button: { minWidth: 76, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondary: { color: theme.colors.olive, fontSize: 13 },
  preview: { flex: 1, backgroundColor: theme.colors.cameraPreview },
  footer: { padding: theme.spacing.lg, gap: theme.spacing.md },
  hint: { textAlign: 'center', color: theme.colors.muted },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spacer: { width: 76 },
  shutter: { width: 76, height: 76, borderRadius: 38, backgroundColor: theme.colors.olive, alignItems: 'center', justifyContent: 'center' },
  shutterCenter: { width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: theme.colors.onOlive },
  disabled: { opacity: 0.45 },
  error: { color: theme.colors.error, textAlign: 'center', lineHeight: 22 },
});
