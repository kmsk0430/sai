export const fontAssets = {
  Pretendard: require('@/assets/fonts/Pretendard-Regular.ttf'),
  GowunBatang: require('@/assets/fonts/GowunBatang-Regular.ttf'),
  GowunDodum: require('@/assets/fonts/GowunDodum-Regular.ttf'),
  Lora: require('@/assets/fonts/Lora-Regular.ttf'),
  NanumMyeongjo: require('@/assets/fonts/NanumMyeongjo-Regular.ttf'),
  NanumMyeongjoBold: require('@/assets/fonts/NanumMyeongjo-Bold.ttf'),
};

// 표시 순서와 저장 ID를 분리해 순서가 바뀌어도 선택한 폰트를 유지한다.
export const typographyPresets = {
  'gowun-batang': {
    label: 'A', name: '부드러운 명조', description: '종이 일기장처럼 차분한 글씨',
    families: '고운바탕 + Pretendard',
    fonts: { heading: 'GowunBatang', reading: 'GowunBatang', ui: 'Pretendard', latin: 'GowunBatang' },
  },
  pretendard: {
    label: 'B', name: '담백한 고딕', description: '깔끔하고 또렷하게 읽히는 글씨',
    families: 'Pretendard + Lora',
    fonts: { heading: 'Pretendard', reading: 'Pretendard', ui: 'Pretendard', latin: 'Lora' },
  },
  'gowun-dodum': {
    label: 'C', name: '둥근 고딕', description: '편안하고 다정하게 다가오는 글씨',
    families: '고운돋움 + Lora',
    fonts: { heading: 'GowunDodum', reading: 'GowunDodum', ui: 'Pretendard', latin: 'Lora' },
  },
  'nanum-myeongjo': {
    label: 'D', name: '단정한 명조', description: '차분한 문집처럼 단정한 글씨',
    families: '나눔명조 + Pretendard',
    fonts: { heading: 'NanumMyeongjoBold', reading: 'NanumMyeongjo', ui: 'Pretendard', latin: 'NanumMyeongjo' },
  },
} as const;

export type TypographyId = keyof typeof typographyPresets;
export const DEFAULT_TYPOGRAPHY: TypographyId = 'gowun-batang';
export const typographyOrder: readonly TypographyId[] = ['gowun-batang', 'pretendard', 'gowun-dodum', 'nanum-myeongjo'];

export function isTypographyId(value: unknown): value is TypographyId {
  return typeof value === 'string' && Object.hasOwn(typographyPresets, value);
}

export const textStyles = {
  brand: { fontSize: 28, lineHeight: 38 },
  title: { fontSize: 30, lineHeight: 42 },
  body: { fontSize: 17, lineHeight: 31 },
  caption: { fontSize: 11, lineHeight: 20 },
  label: { fontSize: 13, lineHeight: 22 },
  date: { fontSize: 10, lineHeight: 20 },
  number: { fontSize: 52, lineHeight: 66 },
  symbol: { fontSize: 20, lineHeight: 24 },
} as const;

