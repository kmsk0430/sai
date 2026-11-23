import { Feather } from '@react-native-vector-icons/feather';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

export interface Option<Value> { value: Value; label: string; icon?: ComponentProps<typeof Feather>['name']; accessibilityLabel?: string }

/** 가로로 나란히 놓고 하나만 고르는 선택지. */
export function OptionGroup<Value extends string | number>({ label, options, value, onChange, disabled = false, style }: {
  /** 화면 낭독기가 읽는 묶음 이름. */
  label: string; options: readonly Option<Value>[]; value: Value; onChange: (value: Value) => void; disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.options, style]}>
    {options.map((item) => {
      const checked = item.value === value;
      return <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={item.accessibilityLabel ?? item.label}
        accessibilityState={{ checked, disabled }} disabled={disabled} onPress={() => onChange(item.value)}
        style={[styles.option, !!item.icon && styles.withIcon, checked && styles.selected]}>
        {item.icon && <Feather name={item.icon} size={18} color={checked ? theme.colors.olive : theme.colors.muted} accessible={false} />}
        <AppText style={[styles.label, checked && styles.active]}>{item.label}</AppText>
      </Pressable>;
    })}
  </View>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  options: { flexDirection: 'row', gap: theme.spacing.sm },
  option: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10, borderRadius: theme.radius.button, borderWidth: 1, borderColor: theme.colors.border },
  withIcon: { minHeight: 80 },
  selected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  label: { color: theme.colors.muted, fontSize: 12, textAlign: 'center' },
  active: { color: theme.colors.olive },
});
