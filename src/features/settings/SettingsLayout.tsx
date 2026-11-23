import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { SettingsHeader } from '@/features/settings/SettingsHeader';

/** 설정 화면의 공통 틀: 돌아가기 머리글과 폭을 제한한 스크롤 본문. */
export function SettingsLayout({ title, children, footer, fill = false }: {
  title: string; children: ReactNode;
  /** 스크롤 밖 아래에 고정할 내용. */
  footer?: ReactNode;
  /** 본문이 짧아도 화면 높이를 채워 가운데 정렬 등을 할 수 있게 한다. */
  fill?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  return <Screen>
    <ScrollView contentContainerStyle={[styles.content, fill && styles.fill]}>
      <SettingsHeader title={title} />
      {children}
    </ScrollView>
    {footer}
  </Screen>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.xl },
  fill: { flexGrow: 1 },
});
