import { DialogProvider } from '@/components/DialogProvider';
import { Stack, ThemeProvider as NavigationThemeProvider, DarkTheme, DefaultTheme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { TypographyProvider } from '@/features/settings/TypographyProvider';
import { AppThemeProvider, useTheme } from '@/features/appearance/ThemeProvider';
import { OnboardingProvider, useOnboarding } from '@/features/onboarding/OnboardingProvider';
import { PlaceMemoryEvents } from '@/features/memories/PlaceMemoryEvents';
import { LockProvider } from '@/features/lock/LockProvider';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
      <TypographyProvider>
        <OnboardingProvider>
          <DialogProvider><LockProvider><AppNavigator /></LockProvider></DialogProvider>
        </OnboardingProvider>
      </TypographyProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

function AppNavigator() {
  const { theme, colorScheme } = useTheme();
  const base = colorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = { ...base, colors: { ...base.colors, primary: theme.colors.olive, background: theme.colors.paper,
    card: theme.colors.paper, text: theme.colors.ink, border: theme.colors.border, notification: theme.colors.olive } };
  const { completed } = useOnboarding();
  return <NavigationThemeProvider value={navigationTheme}>
    <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    {completed && <PlaceMemoryEvents />}
    <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: theme.colors.paper }, headerTintColor: theme.colors.ink, headerShadowVisible: false, contentStyle: { backgroundColor: theme.colors.paper } }}>
    <Stack.Protected guard={!completed}>
      <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
    </Stack.Protected>
    <Stack.Protected guard={completed}>
      <Stack.Screen name="index" />
      <Stack.Screen name="search" />
      <Stack.Screen name="records/new" />
      <Stack.Screen name="records/[id]" />
      <Stack.Screen name="records/[id]/edit" />
      <Stack.Screen name="records/[id]/share" />
      <Stack.Screen name="settings/index" />
      <Stack.Screen name="settings/appearance" />
      <Stack.Screen name="settings/app" />
      <Stack.Screen name="records/[id]/photo" />
      <Stack.Screen name="settings/backup" />
      <Stack.Screen name="settings/lock" />
      <Stack.Screen name="settings/font-licenses" />
    </Stack.Protected>
    </Stack>
  </NavigationThemeProvider>;
}
