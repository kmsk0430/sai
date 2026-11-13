# 사이 · 공통 디자인과 글꼴

## 디자인 기준

종이빛 배경·올리브 포인트·여백은 기존 [시안](./design/sai-concept.html)을 기준으로 한다. 색상·간격·모서리는 `src/constants/theme.ts`에 모아 둔다.

앱 기본 글꼴은 **A · 부드러운 명조(고운바탕)**이다. 홈 상단의 설정 아이콘에서 A·B·C·D를 선택하면 현재 화면과 홈·작성·상세 등 모든 화면에 즉시 적용된다. 선택은 기기의 SQLite에 저장하며 다음 실행에도 유지된다. 기록 내용과 기록 시각은 변경하지 않는다.

## 글꼴 조합

| 선택 | 한글 제목 | 기록 본문·입력 | 버튼·안내 | 영문 월·큰 날짜 숫자 |
| --- | --- | --- | --- | --- |
| A · 부드러운 명조 (기본) | 고운바탕 | 고운바탕 | Pretendard | 고운바탕 |
| B · 담백한 고딕 | Pretendard | Pretendard | Pretendard | Lora |
| C · 둥근 고딕 | 고운돋움 | 고운돋움 | Pretendard | Lora |
| D · 단정한 명조 | 나눔명조 Bold | 나눔명조 Regular | Pretendard | 나눔명조 Regular |

각 한글 폰트에도 영문·숫자가 포함돼 있어 일반 문장 안의 혼합 입력을 지원한다. Lora는 영문·숫자 표시용으로 사용하고 한글 문자열에 직접 지정하지 않는다. 설정 화면의 예시 카드는 현재 선택과 무관하게 각 조합의 실제 폰트로 표시한다.

## 코드에서 사용하기

- `src/constants/typography.ts`: 기본 선택, A·B·C·D 조합, 폰트 자산, 공통 글자 크기·줄 높이.
- `src/components/AppText.tsx`: 공통 텍스트. `brand`, `title`, `body`, `caption`, `label`, `date`, `number`, `symbol` 역할을 지원한다.
- 일반 UI 텍스트는 `AppText`로 작성하고 제목·기록 본문에는 해당 variant를 지정한다. 아이콘용 문자에는 `symbol`을 사용해 글꼴별 누락·모양 변경을 피한다.
- 화면별 여백·정렬은 해당 화면의 `StyleSheet`에 둔다. 같은 역할의 스타일을 바꿀 때는 공통 값부터 검토한다.
- `TextInput`은 `useTypography().fonts.reading`을 적용한다.
- `TypographyProvider`가 로컬 폰트와 저장한 설정을 준비한 뒤 화면을 표시한다. 준비 실패 시 재시도를 제공하며, 선택 저장 실패 시 이전 글꼴을 유지한다.
- 폰트 선택을 바꿔도 화면 트리를 다시 마운트하지 않아 화면의 입력 상태를 유지한다.

## 폰트 파일과 라이선스

폰트를 앱 자산에 포함해 실행 중 외부 폰트 서버에 의존하지 않는다. 현재는 호환성을 위해 원본 정적 TTF 파일을 사용한다. 나눔명조는 제목용 Bold와 본문용 Regular를 각각 포함한다. 지원하지 않는 굵기를 임의로 지정하지 않는다.

- 원본 파일·출처·SHA-256·배포 조건: [assets/fonts/README.md](../assets/fonts/README.md)
- 원문 저작권 고지·라이선스: `assets/fonts/licenses/`
- 앱 내 열람: 설정 → 사용한 폰트와 라이선스
- 앱에 표시하는 원문: `src/features/settings/fontLicenses.json`. 폰트 교체 시 원본 라이선스와 함께 갱신한다.

모든 포함 폰트는 OFL 1.1이다. 상업용 Android·iOS 앱에 포함할 수 있으며 저작권 고지와 라이선스를 함께 제공한다. 폰트 자체를 단독 판매하거나 라이선스 조건 없이 재배포하지 않는다.

## 검증

- 실제 TTF에서 한글 폰트의 한글 예문·영문 대소문자·숫자와 Lora의 영문·숫자 글리프 확인.
- DB v1 → v2 마이그레이션 시 기존 기록 보존, 기본 A, 네 가지 조합의 저장·조회 및 알 수 없는 설정값의 A 대체 확인.
- Android 에뮬레이터에서 설정 선택·미리보기·라이선스 화면 확인. iOS 실기기 확인은 남아 있다.

## 표시 순서 변경과 기존 선택 유지

설정에 보이는 A·B·C·D는 표시용 문자이며, 저장은 `gowun-batang`·`pretendard`·`gowun-dodum`·`nanum-myeongjo`처럼 폰트를 식별하는 ID를 사용한다. 표시 순서를 바꿔도 선택한 폰트는 바뀌지 않는다.

이전 `typography` 설정의 A는 Pretendard(새 B), B는 고운바탕(새 A), C는 고운돋움(새 C)으로 이관한다. 새 값은 `typography-preset` 설정에 저장한다. 기존에 고른 폰트는 유지하며, 저장값이 없는 새 설치의 기본은 A다.
