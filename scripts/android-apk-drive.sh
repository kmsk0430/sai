#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [[ -n "${SAI_GOOGLE_DRIVE_DIR:-}" ]]; then
  drive_dir="$SAI_GOOGLE_DRIVE_DIR"
else
  drive_candidates=()
  for account in "$HOME"/Library/CloudStorage/GoogleDrive* /Volumes/GoogleDrive*; do
    for root in '내 드라이브' 'My Drive'; do
      if [[ -d "$account/$root" ]]; then
        drive_candidates+=("$account/$root")
      fi
    done
  done
  if [[ ${#drive_candidates[@]} -ne 1 ]]; then
    echo 'Google Drive 폴더를 하나로 확인할 수 없어요. SAI_GOOGLE_DRIVE_DIR에 내 드라이브 경로를 지정해주세요.' >&2
    exit 1
  fi
  drive_dir="${drive_candidates[0]}"
fi

if [[ ! -d "$drive_dir" || ! -w "$drive_dir" ]]; then
  echo 'Google Drive 폴더에 쓸 수 없어요. Drive 연결과 폴더 권한을 확인해주세요.' >&2
  exit 1
fi
if [[ ! -x android/gradlew ]]; then
  echo 'Android 빌드 설정이 없어요. 먼저 npx expo prebuild --platform android를 실행해주세요.' >&2
  exit 1
fi

if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" && -d "$HOME/Library/Android/sdk" ]]; then
  export ANDROID_HOME="$HOME/Library/Android/sdk"
fi
if [[ -z "${JAVA_HOME:-}" && -x /usr/libexec/java_home ]]; then
  if java17_home=$(/usr/libexec/java_home -F -v 17 2>/dev/null); then
    export JAVA_HOME="$java17_home"
  fi
fi

# 빌드가 실패하면 기존 Drive 파일을 그대로 둔다.
(cd android && ./gradlew :app:assembleRelease)
apk='android/app/build/outputs/apk/release/app-release.apk'
if [[ ! -s "$apk" ]]; then
  echo '릴리스 APK를 찾지 못했어요.' >&2
  exit 1
fi

destination="$drive_dir/사이 테스트"
mkdir -p "$destination"
pending=$(mktemp "$destination/.sai-apk.XXXXXX")
trap 'rm -f "$pending"' EXIT
cp "$apk" "$pending"
mv -f "$pending" "$destination/sai-latest.apk"
echo '내 드라이브/사이 테스트/sai-latest.apk에 복사했어요. 실제 업로드는 Google Drive가 동기화해요.'
