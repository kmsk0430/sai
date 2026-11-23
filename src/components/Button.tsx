import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

/** 화면 폭을 채우는 기본 버튼. primary는 주된 동작, secondary는 테두리만 있는 보조 동작이다. */
export function Button({ label, variant = 'primary', disabled = false, onPress, style, children }: {
  label: string; variant?: 'primary' | 'secondary'; disabled?: boolean; onPress: () => void;
  style?: StyleProp<ViewStyle>;
  /** 이름 아래에 덧붙일 보조 내용. */
  children?: ReactNode;
}) {
  const styles = useThemedStyles(createStyles);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, styles[variant], pressed && styles.pressed, disabled && styles.disabled, style]}>
    <AppText style={variant === 'primary' ? styles.primaryLabel : styles.secondaryLabel}>{label}</AppText>
    {children}
  </Pressable>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  button: { borderRadius: theme.radius.button, minHeight: 48, padding: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: theme.colors.olive },
  secondary: { borderWidth: 1, borderColor: theme.colors.actionBorder },
  primaryLabel: { color: theme.colors.onOlive },
  secondaryLabel: { color: theme.colors.olive },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
});
