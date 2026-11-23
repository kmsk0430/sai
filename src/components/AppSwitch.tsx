import { Switch } from 'react-native';
import { useTheme } from '@/features/appearance/ThemeProvider';

/** 테마 색을 입힌 스위치. busy는 처리 중, unavailable은 켤 대상이 없는 상태를 흐리게 표시한다. */
export function AppSwitch({ label, value, onValueChange, disabled = false, busy = false, unavailable = false }: {
  label: string; value: boolean; onValueChange: (value: boolean) => void; disabled?: boolean; busy?: boolean; unavailable?: boolean;
}) {
  const { theme } = useTheme();
  const offTrack = unavailable ? theme.colors.switchTrackDisabled : theme.colors.border;
  return <Switch accessibilityLabel={label} disabled={disabled || busy || unavailable} value={value} onValueChange={onValueChange}
    trackColor={{ false: offTrack, true: theme.colors.switchTrackOn }} ios_backgroundColor={offTrack}
    thumbColor={busy || unavailable ? theme.colors.switchThumbDisabled : value ? theme.colors.olive : theme.colors.switchThumbOff} />;
}
