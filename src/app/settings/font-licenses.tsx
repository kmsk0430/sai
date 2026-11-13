import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { SettingsHeader } from '@/features/settings/SettingsHeader';
import licenses from '@/features/settings/fontLicenses.json';

export default function FontLicensesScreen() {
  const styles = useThemedStyles(createStyles);
  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <SettingsHeader title="폰트 라이선스" />
      <AppText variant="title" style={styles.title}>사용한 폰트</AppText>
      <AppText variant="caption">이 앱은 SIL Open Font License 1.1로 배포되는 폰트를 사용합니다.</AppText>
      {licenses.map((license) => <View key={license.name} style={styles.license}>
        <AppText variant="body">{license.name}</AppText>
        <AppText selectable variant="caption" style={styles.licenseText}>{license.text}</AppText>
      </View>)}
    </ScrollView>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingTop: 12, paddingBottom: theme.spacing.xl },
  title: { fontSize: 25, marginBottom: theme.spacing.md },
  license: { marginTop: theme.spacing.xl, gap: theme.spacing.md },
  licenseText: { color: theme.colors.muted },
});
