import { DialogOverlay } from '@/components/DialogProvider';
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useTypography } from '@/features/settings/TypographyProvider';
import type { RecordPlace } from '@/features/records/types';
import { normalizePlace, PLACE_ADDRESS_LIMIT, PLACE_NAME_LIMIT } from '@/features/places/place';

export function PlaceForm({ place, onApply, onCancel }: {
  place?: RecordPlace;
  onApply: (place: RecordPlace | undefined) => void;
  onCancel: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { theme, colorScheme } = useTheme();
  const { fonts } = useTypography();
  const [name, setName] = useState(place?.name ?? '');
  const [address, setAddress] = useState(place?.address ?? '');
  const [confirming, setConfirming] = useState(false);

  function cancel() {
    if (name === (place?.name ?? '') && address === (place?.address ?? '')) { onCancel(); return; }
    Keyboard.dismiss();
    setConfirming(true);
  }

  return <Modal visible animationType="slide" onRequestClose={confirming ? () => setConfirming(false) : cancel}>
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView accessibilityElementsHidden={confirming} importantForAccessibility={confirming ? 'no-hide-descendants' : 'auto'} style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Pressable accessibilityRole="button" onPress={cancel} style={styles.cancel}><AppText style={styles.secondary}>취소</AppText></Pressable>
          <AppText variant="title" style={styles.title}>어디에서의 순간인가요.</AppText>
          <AppText style={styles.description}>장소 이름이나 주소 중 하나만 적어도 괜찮아요.</AppText>
          <AppText style={styles.label}>장소 이름 · 선택</AppText>
          <TextInput accessibilityLabel="장소 이름" placeholder="예: 자주 가는 카페" placeholderTextColor={theme.colors.muted}
            value={name} onChangeText={setName} maxLength={PLACE_NAME_LIMIT} keyboardAppearance={colorScheme} selectionColor={theme.colors.olive} style={[styles.input, { fontFamily: fonts.reading }]} />
          <AppText style={styles.count}>{name.length} / {PLACE_NAME_LIMIT}</AppText>
          <AppText style={styles.label}>주소 · 선택</AppText>
          <TextInput accessibilityLabel="장소 주소" placeholder="예: 서울시 성동구 성수동" placeholderTextColor={theme.colors.muted}
            value={address} onChangeText={setAddress} maxLength={PLACE_ADDRESS_LIMIT} multiline textAlignVertical="top" keyboardAppearance={colorScheme} selectionColor={theme.colors.olive}
            style={[styles.input, styles.address, { fontFamily: fonts.reading }]} />
          <AppText style={styles.count}>{address.length} / {PLACE_ADDRESS_LIMIT}</AppText>
          <AppText style={styles.description}>장소 이름과 주소는 자유롭게 적어주세요. 여기서 입력한 장소는 자동 주소보다 우선해요.</AppText>
        </ScrollView>
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" onPress={() => onApply(normalizePlace({ name, address, source: 'manual', coordinates: address.trim() === place?.address ? place.coordinates : undefined }))} style={styles.apply}>
            <AppText style={styles.applyText}>{name.trim() || address.trim() ? '이 장소로 남기기' : '장소 없이 남기기'}</AppText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      {confirming && <DialogOverlay inline title="장소 입력에서 나갈까요?" message="지금 나가면 입력한 장소가 저장되지 않아요."
        actions={[
          { text: '계속 입력', style: 'cancel', onPress: () => setConfirming(false) },
          { text: '저장하지 않고 나가기', style: 'destructive', onPress: onCancel },
        ]} onSelect={(action) => action.onPress?.()} />}
    </SafeAreaView>
  </Modal>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { flexGrow: 1, padding: theme.spacing.lg, width: '100%', maxWidth: 600, alignSelf: 'center' },
  cancel: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  secondary: { color: theme.colors.back, fontSize: 13 },
  title: { color: theme.colors.ink, fontSize: 25, marginTop: 34, marginBottom: 16 },
  description: { color: theme.colors.muted, fontSize: 12, lineHeight: 23, marginBottom: 16 },
  label: { color: theme.colors.attachment, fontSize: 12, marginTop: 20, marginBottom: 10 },
  input: { color: theme.colors.ink, borderBottomWidth: 1, borderColor: theme.colors.border, minHeight: 48, fontSize: 16, paddingVertical: 12 },
  address: { minHeight: 100 },
  count: { color: theme.colors.muted, fontSize: 12, textAlign: 'right', marginTop: 8, marginBottom: 12 },
  footer: { padding: theme.spacing.lg, width: '100%', maxWidth: 600, alignSelf: 'center' },
  apply: { backgroundColor: theme.colors.olive, borderRadius: theme.radius.button, minHeight: 49, padding: 16, alignItems: 'center' },
  applyText: { color: theme.colors.onOlive, fontSize: 13 },
});
