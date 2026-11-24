const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * 기록과 사진이 앱 전용 저장 공간에만 있어 앱을 지우면 모두 사라진다. 이 속성을 켜면 Android의 삭제
 * 확인창에 "앱 데이터 유지" 선택이 생기고, 선택한 채 지운 뒤 다시 설치하면 데이터가 그대로 남는다.
 */
module.exports = function withFragileUserData(config) {
  return withAndroidManifest(config, (result) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults);
    application.$['android:hasFragileUserData'] = 'true';
    return result;
  });
};
