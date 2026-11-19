import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { Feather } from '@react-native-vector-icons/feather';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { RecordImage } from '@/features/photos/RecordImage';
import type { RecordPhoto } from '@/features/records/types';

const maxZoom = 4;

function limitOffset(offset: number, size: number, zoom: number) {
  'worklet';
  const edge = size * (zoom - 1) / 2;
  return Math.min(edge, Math.max(-edge, offset));
}

export function PhotoViewer({ photo, label }: { photo: RecordPhoto; label: string }) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const zoom = useSharedValue(1);
  const pinchStart = useSharedValue(1);
  const frame = useSharedValue({ width: 0, height: 0 });
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const panStart = useSharedValue({ x: 0, y: 0 });

  function reset() {
    zoom.value = 1;
    x.value = 0;
    y.value = 0;
  }

  function adjustZoom(delta: number) {
    const next = Math.min(maxZoom, Math.max(1, zoom.get() + delta));
    zoom.set(next);
    x.set(limitOffset(x.get(), frame.get().width, next));
    y.set(limitOffset(y.get(), frame.get().height, next));
  }

  const pinch = Gesture.Pinch().onStart(() => {
    pinchStart.value = zoom.value;
  }).onUpdate((event) => {
    zoom.value = Math.min(maxZoom, Math.max(1, pinchStart.value * event.scale));
    x.value = limitOffset(x.value, frame.value.width, zoom.value);
    y.value = limitOffset(y.value, frame.value.height, zoom.value);
  });
  const pan = Gesture.Pan().maxPointers(1).onStart(() => {
    panStart.value = { x: x.value, y: y.value };
  }).onUpdate((event) => {
    x.value = limitOffset(panStart.value.x + event.translationX, frame.value.width, zoom.value);
    y.value = limitOffset(panStart.value.y + event.translationY, frame.value.height, zoom.value);
  });
  const photoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: zoom.value }],
  }));

  return <GestureHandlerRootView style={styles.root}>
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan)}>
      <View style={styles.frame} onLayout={({ nativeEvent }) => {
        const { width, height } = nativeEvent.layout;
        frame.value = { width, height };
        reset();
      }}>
        <Animated.View style={[styles.photo, photoStyle]}>
          <RecordImage photo={photo} label={label} contain style={styles.photo} />
        </Animated.View>
      </View>
    </GestureDetector>
    <View style={styles.controls}>
      <Pressable accessibilityRole="button" accessibilityLabel="사진 축소" style={styles.button}
        onPress={() => adjustZoom(-0.5)}>
        <Feather name="zoom-out" size={20} color={theme.colors.ink} accessible={false} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="사진 확대 초기화" style={styles.button} onPress={reset}>
        <Feather name="maximize" size={20} color={theme.colors.ink} accessible={false} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="사진 확대" style={styles.button}
        onPress={() => adjustZoom(0.5)}>
        <Feather name="zoom-in" size={20} color={theme.colors.ink} accessible={false} />
      </Pressable>
    </View>
  </GestureHandlerRootView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  root: { flex: 1 },
  frame: { flex: 1, overflow: 'hidden' },
  photo: { flex: 1, width: '100%', backgroundColor: theme.colors.paper },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: theme.spacing.sm, padding: theme.spacing.md },
  button: { width: 48, height: 48, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.button, alignItems: 'center', justifyContent: 'center' },
});
