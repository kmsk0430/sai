module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (process.env.EXPO_PUBLIC_GOOGLE_DRIVE_ENABLED !== 'true' || !iosClientId?.endsWith('.apps.googleusercontent.com')) return config;

  const iosUrlScheme = iosClientId.split('.').reverse().join('.');
  return {
    ...config,
    ios: { ...config.ios, bundleIdentifier: config.ios?.bundleIdentifier ?? 'com.sai.diary' },
    plugins: [
      ...(config.plugins ?? []),
      ['@react-native-google-signin/google-signin', { iosUrlScheme }],
    ],
  };
};
