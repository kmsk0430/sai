import { useMemo } from 'react';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';

/** 같은 팔레트를 쓰는 동안 StyleSheet를 재사용하고 테마가 바뀔 때만 갱신한다. */
export function useThemedStyles<Styles>(createStyles: (theme: AppTheme) => Styles): Styles {
  const { theme } = useTheme();
  return useMemo(() => createStyles(theme), [createStyles, theme]);
}
