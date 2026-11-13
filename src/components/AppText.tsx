import { Text, type TextProps } from 'react-native';
import { textStyles } from '@/constants/typography';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useTypography } from '@/features/settings/TypographyProvider';

type Variant = keyof typeof textStyles;

export function AppText({ variant = 'label', style, ...props }: TextProps & { variant?: Variant }) {
  const { theme } = useTheme();
  const { fonts } = useTypography();
  const fontFamily = variant === 'symbol' ? undefined
    : variant === 'number' || variant === 'date' ? fonts.latin
      : variant === 'brand' || variant === 'title' ? fonts.heading
        : variant === 'body' ? fonts.reading : fonts.ui;

  return <Text {...props} style={[{ color: theme.colors.ink, fontFamily }, textStyles[variant], style]} />;
}
