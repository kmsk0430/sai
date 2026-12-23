# 사이 · SAI

사진 한 장이나 짧은 글로 하루를 남기고, 기억나는 장소나 단어로 다시 찾는 개인 기록 앱입니다.
계정 없이 기록을 기기에 저장하고, 원하는 순간만 골라 이미지 카드로 나눌 수 있습니다.

**개발 중 · Android 우선**
React Native · Expo SDK 58 · TypeScript · Expo Router · SQLite

## 기록을 남기고 다시 찾기

- **기록하기** — 사진만으로도, 글만으로도 저장할 수 있습니다. 직접 찍거나 갤러리에서 고른 사진을 최대 10장까지 정렬하고 기록 날짜와 시간을 바꿀 수 있습니다.
- **장소 남기기** — 장소와 주소를 직접 입력하거나 사진 위치로 주소를 찾습니다. 촬영 위치 저장과 갤러리 원본 위치 읽기는 각각 기본으로 꺼져 있습니다.
- **다시 찾기** — 메모·장소 이름·주소로 검색하거나 별을 표시한 기록만 모아 봅니다.
- **나누기** — 대표 사진과 글을 카드로 공유합니다. 장소 이름과 주소는 직접 선택해야 포함됩니다.
- **보관하기** — 기록과 사진을 ZIP 파일로 내보내고 다른 기기에서 복원할 수 있습니다. Google Drive 연동은 별도 설정이 필요합니다.

[기록 검색](docs/search-and-favorites.md) · [사진과 위치](docs/photo-location.md) · [공유 카드](docs/share-card.md) · [화면과 글꼴](docs/appearance.md)

## 사진과 기록을 함께 복원하는 방법

글과 사진 경로는 SQLite에, 사진 파일은 앱의 영구 저장 영역에 보관합니다.
그래서 갤러리에서 원본을 지워도 저장한 사진은 남습니다. 다만 SQLite 트랜잭션을 롤백해도
이미 복사하거나 삭제한 파일은 되돌아오지 않습니다. 복원 도중 오류가 나도 기존 기록에서 사진이 사라지지 않도록 작업 순서를 나눴습니다.

1. ZIP을 임시 공간에 풀고 파일 경로, 중복 ID, 사진 연결, 크기와 체크섬을 검사합니다.
2. 교체할 기록 수를 보여주고 사용자 확인을 받습니다. 복원하면 현재 기록 전체가 백업 내용으로 교체됩니다.
3. 기존 파일과 이름이 겹치지 않게 사진을 복사하고 검증한 뒤, SQLite 트랜잭션에서 기록을 교체합니다.
4. 커밋 전에 실패하면 새로 복사한 파일을 정리합니다. 커밋을 확인한 뒤에만 이전 사진을 정리하며, DB 참조 여부를 확인할 수 없는 파일은 보존합니다.

[복원 구현](src/features/backup/repository.ts) · [백업 형식 검사](src/features/backup/manifest.ts) · [백업 테스트](tests/backup.test.cjs) · [설계와 한계](docs/backup.md)

## 사용 전 알아둘 점

- **앱 삭제 전**에는 백업을 앱 외부에 저장하고 파일이 실제로 남았는지 확인하세요. Android에서 공유창을 닫은 뒤 표시되는 내보내기 시각만으로는 저장 성공을 확인할 수 없습니다.
- **앱 잠금**은 4자리 비밀번호와 선택적 생체 인증으로 화면 접근을 제한합니다. DB, 사진, 내보낸 ZIP은 암호화하지 않습니다. [앱 잠금의 범위](docs/app-lock.md)
- **Google Drive**에는 사용자가 백업 버튼을 누를 때 업로드합니다. 자동 동기화는 지원하지 않습니다.

## 로컬 실행

Node.js LTS와 npm을 준비하세요. Android에서는 Android Studio와 실행 중인 에뮬레이터 또는 연결된 개발 기기가 필요합니다.
저장소 루트에서 다음 명령을 실행하면 의존성 설치 후 Android 앱을 빌드하고 실행합니다.

```sh
npm ci
npm run android
```

개발 빌드가 이미 설치되어 있다면 `npm start`로 개발 서버를 다시 시작할 수 있습니다.
iOS 빌드는 macOS와 Xcode에서 `npm run ios`로 실행합니다. `npm run web`은 화면 확인용입니다.

기본 기록 기능에는 외부 API 키가 필요 없습니다. Drive 연동을 시험하려면
[OAuth 설정과 네이티브 빌드 절차](docs/backup.md)를 확인하세요.
Android 테스트 APK를 개인 Drive 폴더로 복사하는 `npm run android:apk:drive`는 개발자용 배포 스크립트입니다.

## 검증

```sh
npm run typecheck
npm run lint
npm run test:backup
npm run test:photo-location
npm run test:lock
```

Android 에뮬레이터에서 기록 작성·수정·삭제와 앱 재실행 후 데이터 유지를 확인했습니다.
iOS 실기기, 실제 Google Drive 업로드, 대용량 복원 중 저장 공간 부족과 강제 종료 상황은 추가 검증이 필요합니다.

[Android 검증 기록](docs/release-validation.md) · [기능별 진행 상황](docs/todo.md) · [포함된 글꼴과 라이선스](assets/fonts/README.md)
