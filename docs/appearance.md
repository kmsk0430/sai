# 화면 모드와 공통 테마

설정 → **나에게 편한 화면**에서 `시스템 / 라이트 / 다크`를 선택한다. 기본은 시스템이며, 라이트·다크를 직접 선택하면 기기 모드와 무관하게 유지한다. 시스템 선택에서는 기기 설정 변경을 실행 중에도 반영한다.

## 디자인과 적용 범위

- 라이트: 종이빛·올리브 팔레트를 유지하고 날짜·안내·시간·탭 등 보조 글자색을 `#686F60`으로 강화한다. 기존 9~10px 보조 글자는 12px로 조정했다.
- 꺼진 스위치의 손잡이는 배경과 구별되는 색을 쓰며, 삭제 등 파괴적 확인 동작은 `danger` 색을 적용한다.
- 다크: 먹색 배경 `#1C1E1A`, 종이빛 회백색 본문 `#E7E6DD`, 밝은 올리브 버튼 `#A2B18D`.
- 홈·작성·상세·설정·백업·첫 실행 안내·촬영·장소 입력·사진 실패 안내에 같은 팔레트를 적용한다. 사진의 원래 색은 바꾸지 않는다.
- 상태 표시줄·내비게이터·기본 대화상자·날짜 선택창·키보드의 앱 모드를 연결한다. 외부 사진 선택창·공유 대상 앱 등 앱 밖의 UI는 OS와 해당 앱 정책을 따른다.
- 공유 카드 미리보기와 PNG 결과는 앱 모드와 관계없이 기존 라이트 팔레트를 쓴다. 글꼴 선택과 공개 옵션은 기존대로 적용한다.
- 화면 모드 변경으로 화면 트리를 다시 마운트하지 않는다. 입력 내용과 화면 상태를 유지한다.

## 공통 코드

- `src/constants/theme.ts`: `lightTheme`, `darkTheme`, 공통 간격·모서리, `AppTheme`, `ThemeMode`, `resolveColorScheme`.
- `src/features/appearance/ThemeProvider.tsx`: 저장된 선택을 먼저 읽고 화면을 준비한다. `useColorScheme`으로 시스템 변경을 구독하고 `Appearance.setColorScheme`으로 기본 UI를 맞춘다. 웹에서는 네이티브 강제 설정 없이 앱 팔레트만 적용한다.
- `useTheme()`: 현재 `theme`, `colorScheme`, 선택한 `mode`, 저장 상태와 `selectMode`를 제공한다.
- `useThemedStyles(createStyles)`: 팔레트가 바뀔 때만 해당 `StyleSheet`를 갱신한다. `createStyles`는 컴포넌트 밖에 정의한다.
- `AppText`의 기본 글자색도 현재 팔레트를 사용한다.

```tsx
const styles = useThemedStyles(createStyles);
const { theme } = useTheme();

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  panel: { backgroundColor: theme.colors.surface },
  button: { backgroundColor: theme.colors.olive },
  buttonText: { color: theme.colors.onOlive },
});
```

새 화면에는 고정 라이트 `StyleSheet`나 화면별 `isDark` 색상 분기를 추가하지 않는다. 배경은 `paper`, 별도 면은 `surface`, 주요 버튼 글자는 `onOlive`를 사용한다. 흰색 토큰을 버튼 글자와 패널 배경에 함께 쓰지 않는다. 공유 카드처럼 의도적으로 고정된 출력만 `lightTheme`을 직접 가져온다.

## 저장과 시작 화면

- SQLite `settings`의 `appearance-mode`에 `system/light/dark`를 저장한다. 값이 없거나 알 수 없는 값이면 시스템을 따른다. DB 스키마 변경은 없다.
- 저장에 성공한 뒤 화면에 적용하며 실패하면 이전 선택을 유지하고 재시도를 안내한다.
- 파일 백업·복원은 화면 모드를 포함하거나 덮어쓰지 않는다. 기록의 내용·날짜·사진·장소도 모드 변경과 무관하다.
- `app.json`의 `userInterfaceStyle`은 `automatic`이며 네이티브 설정 반영에는 새 빌드가 필요하다.
- OS 시작 화면에는 라이트·다크 배경과 기존 로고의 밝은 버전을 연결한다. 기존 아이콘·로고 파일은 변경하지 않는다. 네이티브 시작 화면은 JavaScript 설정을 읽기 전 OS가 표시하므로 기기 모드의 영향을 받을 수 있다.

## 검증

- `node --test tests/backup.test.cjs tests/photo-location.test.cjs`: 모드 기본값·저장·잘못된 값 복구·시스템/강제 모드 해석, 저장 실패 때 기존 기록·선택 보존, 복원 시 모드 유지.
- 라이트·다크의 본문·날짜·시간·탭·뒤로가기·메타데이터·첨부·안내·상세 날짜·동작·위험 동작 색을 `paper` 배경에서 4.5:1 이상으로 검사한다. 주요 버튼 글자와 배경, 다크의 보조 글자·안내·오류·동작 색과 `surface` 배경도 검사한다. 모든 배경 조합이나 실기기의 야외 가독성을 검증한 것은 아니다.
- 이전 검증에서 Android 에뮬레이터의 독립 APK로 라이트/다크 전환, 재실행 유지, 시스템 전환 반영, 강제 라이트 유지, 작성 중 입력 보존을 확인했다. 홈·상세·설정·작성·장소 입력·날짜 선택창의 다크 표시와 공유 카드 미리보기의 라이트 유지도 확인했다. 2026-11-16 수정 검증에서는 테마 전환·공유창·카메라 촬영을 다시 실행하지 않았다.
- iOS 실기기·큰 글자·외부 앱의 표시 동작은 별도 검증 대상이다.
