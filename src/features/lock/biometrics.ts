import * as LocalAuthentication from 'expo-local-authentication';
import { withExternalFlow } from '@/features/lock/externalFlow';

/** 기기에 지문·얼굴이 등록돼 있을 때만 생체 인증 옵션을 보여준다. */
export async function biometricsAvailable() {
  try { return await LocalAuthentication.hasHardwareAsync() && await LocalAuthentication.isEnrolledAsync(); }
  catch { return false; }
}

/** 휴대폰에 화면 잠금(PIN·패턴·생체)이 있어야 비밀번호를 잊었을 때 본인 확인을 할 수 있다. */
export async function deviceLockAvailable() {
  try { return await LocalAuthentication.getEnrolledLevelAsync() !== LocalAuthentication.SecurityLevel.NONE; }
  catch { return false; }
}

/** 생체 인증만 받는다. 취소하면 사이의 비밀번호 입력으로 돌아간다. */
export async function authenticateWithBiometrics() {
  try {
    const result = await withExternalFlow(() => LocalAuthentication.authenticateAsync({
      promptMessage: '사이 잠금 해제', cancelLabel: '비밀번호 입력', disableDeviceFallback: true, requireConfirmation: false,
    }));
    return result.success;
  } catch { return false; }
}

/** 비밀번호를 잊었을 때 쓴다. 생체 인증이 없거나 실패하면 휴대폰 잠금(PIN·패턴)으로 확인한다. */
export async function authenticateWithDeviceLock() {
  try {
    const result = await withExternalFlow(() => LocalAuthentication.authenticateAsync({
      promptMessage: '휴대폰 잠금으로 본인 확인', disableDeviceFallback: false,
    }));
    return result.success;
  } catch { return false; }
}
