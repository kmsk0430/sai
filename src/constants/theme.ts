const lightColors = {
  paper: '#F8F7F2',
  ink: '#35372F',
  muted: '#686F60',
  olive: '#657452',
  border: '#E2E3DA',
  white: '#FFFFFF',
  surface: '#FFFFFF',
  onOlive: '#F8F7F2',
  cameraPreview: '#11120F',
  switchThumbOff: '#858780',
  switchThumbDisabled: '#B8BAB0',
  switchTrackDisabled: '#ECEDE7',
  switchTrackOn: '#C9CEBC',
  brandAccent: '#7E8A69',
  date: '#686F60',
  quoteBorder: '#C9CEBC',
  subtle: '#686F60',
  navBorder: '#E6E6DD',
  navActive: '#4D5D3E',
  navMuted: '#686F60',
  back: '#686F60',
  menu: '#686F60',
  dateLabel: '#686F60',
  metadata: '#686F60',
  attachmentBorder: '#DFE3D5',
  attachment: '#686F60',
  hint: '#686F60',
  error: '#9B493D',
  danger: '#A53932',
  dateNumber: '#6C785A',
  dateDetail: '#686F60',
  detailBorder: '#E3E6DA',
  actionBorder: '#DCE1D1',
  action: '#686F60',
  selection: '#ECEFE4',
  shadow: '#536343',
} as const;

export type ThemeColors = { [Key in keyof typeof lightColors]: string };
export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';

const darkColors: ThemeColors = {
  paper: '#1C1E1A', ink: '#E7E6DD', muted: '#A1A599', olive: '#A2B18D',
  border: '#3B4135', white: '#FFFFFF', surface: '#252922', onOlive: '#1D2419', cameraPreview: '#11120F',
  brandAccent: '#AFBE99', date: '#AFB4A6', quoteBorder: '#657452', subtle: '#A1A599',
  navBorder: '#3B4135', navActive: '#AFBE99', navMuted: '#A1A599', back: '#AFB4A6',
  menu: '#AFB4A6', dateLabel: '#AFBE99', metadata: '#A1A599', attachmentBorder: '#454E3D',
  attachment: '#AFBE99', hint: '#A1A599', error: '#D4A58C', dateNumber: '#AFBE99',
  dateDetail: '#AFB4A6', detailBorder: '#3B4135', actionBorder: '#454E3D', action: '#AFBE99',
  selection: '#30372A', shadow: '#000000',
  danger: '#F0A59E', switchThumbOff: '#A1A599', switchThumbDisabled: '#66695E', switchTrackDisabled: '#30342C', switchTrackOn: '#3F5034',
};

const layout = {
  radius: { pill: 20, button: 12, round: 25 },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
} as const;

export interface AppTheme {
  colors: ThemeColors;
  radius: typeof layout.radius;
  spacing: typeof layout.spacing;
}

export const lightTheme: AppTheme = { ...layout, colors: lightColors };
export const darkTheme: AppTheme = { ...layout, colors: darkColors };

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function resolveColorScheme(mode: ThemeMode, system: ColorScheme | null | undefined): ColorScheme {
  return mode === 'system' ? system ?? 'light' : mode;
}
