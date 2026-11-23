import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { SettingsLayout } from '@/features/settings/SettingsLayout';
import licenses from '@/features/settings/fontLicenses.json';

export default function FontLicensesScreen() {
  const styles = useThemedStyles(createStyles);
  return <SettingsLayout title="폰트 라이선스">
      <AppText variant="title" style={styles.title}>사용한 폰트</AppText>
      <AppText variant="caption">이 앱은 SIL Open Font License 1.1로 배포되는 폰트를 사용합니다.</AppText>
      {licenses.map((license) => <View key={license.name} style={styles.license}>
        <AppText variant="body">{license.name}</AppText>
        <AppText selectable variant="caption" style={styles.licenseText}>{license.text}</AppText>
      </View>)}
  </SettingsLayout>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  title: { fontSize: 25, marginBottom: theme.spacing.md },
  license: { marginTop: theme.spacing.xl, gap: theme.spacing.md },
  licenseText: { color: theme.colors.muted },
});
