import { Feather } from '@react-native-vector-icons/feather';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { PIN_LENGTH } from '@/features/lock/pin';

const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** 시스템 키보드를 쓰지 않는 숫자판. 잠금 화면과 설정의 비밀번호 입력이 함께 쓴다. */
export function PinPad({ value, onChange, disabled = false, onBiometrics }: {
  value: string; onChange: (value: string) => void; disabled?: boolean; onBiometrics?: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  function key(label: string, onPress: () => void, content?: React.ReactNode) {
    return <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [styles.key, pressed && styles.pressed, disabled && styles.disabled]}>
      {content ?? <AppText style={styles.digit}>{label}</AppText>}
    </Pressable>;
  }
  return <View style={styles.pad}>
    <View accessible accessibilityLabel={`비밀번호 ${PIN_LENGTH}자리 중 ${value.length}자리 입력`} accessibilityLiveRegion="polite" style={styles.dots}>
      {Array.from({ length: PIN_LENGTH }, (_, index) => <View key={index} style={[styles.dot, index < value.length && styles.filled]} />)}
    </View>
    <View style={styles.keys}>
      {digits.map((digit) => key(digit, () => { if (value.length < PIN_LENGTH) onChange(value + digit); }))}
      {onBiometrics ? key('생체 인증으로 열기', onBiometrics, <Feather name="unlock" size={22} color={theme.colors.olive} accessible={false} />) : <View style={styles.key} />}
      {key('0', () => { if (value.length < PIN_LENGTH) onChange(`${value}0`); })}
      {key('지우기', () => onChange(value.slice(0, -1)), <Feather name="delete" size={22} color={theme.colors.muted} accessible={false} />)}
    </View>
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  pad: { alignItems: 'center', gap: theme.spacing.xl },
  dots: { flexDirection: 'row', gap: theme.spacing.md, minHeight: 24, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: theme.colors.olive },
  filled: { backgroundColor: theme.colors.olive },
  keys: { width: 264, flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.sm },
  key: { width: 88, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.button },
  digit: { fontSize: 26, color: theme.colors.ink },
  pressed: { backgroundColor: theme.colors.selection },
  disabled: { opacity: 0.4 },
});
