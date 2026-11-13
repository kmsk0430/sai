import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { TypographyProvider } from '@/features/settings/TypographyProvider';
import { theme } from '@/constants/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <TypographyProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: theme.colors.paper }, headerTintColor: theme.colors.ink, headerShadowVisible: false, contentStyle: { backgroundColor: theme.colors.paper } }} />
      </TypographyProvider>
    </SafeAreaProvider>
  );
}
