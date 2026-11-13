const lightColors = {
  paper: '#F8F7F2',
  ink: '#35372F',
  muted: '#8A8C80',
  olive: '#657452',
  border: '#E2E3DA',
  white: '#FFFFFF',
  surface: '#FFFFFF',
  onOlive: '#F8F7F2',
  cameraPreview: '#11120F',
  switchThumbOff: '#F8F7F2',
  switchTrackOn: '#C9CEBC',
  brandAccent: '#7E8A69',
  date: '#7D8174',
  quoteBorder: '#C9CEBC',
  subtle: '#979B8E',
  navBorder: '#E6E6DD',
  navActive: '#4D5D3E',
  navMuted: '#909486',
  back: '#797F70',
  menu: '#8C917F',
  dateLabel: '#8A927E',
  metadata: '#8A8E80',
  attachmentBorder: '#DFE3D5',
  attachment: '#7B856D',
  hint: '#9B9F91',
  error: '#A16E50',
  dateNumber: '#6C785A',
  dateDetail: '#838B76',
  detailBorder: '#E3E6DA',
  actionBorder: '#DCE1D1',
  action: '#73805E',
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
  switchThumbOff: '#A1A599', switchTrackOn: '#3F5034',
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
