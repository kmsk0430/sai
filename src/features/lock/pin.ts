export const PIN_LENGTH = 4;
/** 앱을 떠난 뒤 잠그기까지의 시간(초). 0은 떠나는 즉시 잠근다. */
export const lockTimeouts = [0, 60, 300] as const;
export type LockTimeout = typeof lockTimeouts[number];
export const DEFAULT_LOCK_TIMEOUT: LockTimeout = 60;

export interface LockSettings { biometrics: boolean; timeout: LockTimeout; hideContent: boolean }
export const DEFAULT_LOCK_SETTINGS: LockSettings = { biometrics: false, timeout: DEFAULT_LOCK_TIMEOUT, hideContent: true };

export function isValidPin(value: string) {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(value);
}

export function isLockTimeout(value: unknown): value is LockTimeout {
  return lockTimeouts.includes(value as LockTimeout);
}

export interface AttemptState { failures: number; lockedUntil: number }
export const NO_ATTEMPTS: AttemptState = { failures: 0, lockedUntil: 0 };
export const FREE_ATTEMPTS = 5;
const FIRST_WAIT_MS = 30_000;
const MAX_WAIT_MS = 15 * 60_000;

/** 5번째 실패부터 30초, 이후 실패마다 두 배로 늘려 최대 15분까지 기다리게 한다. 기록은 지우지 않는다. */
export function recordFailure(state: AttemptState, now: number): AttemptState {
  const failures = state.failures + 1;
  if (failures < FREE_ATTEMPTS) return { failures, lockedUntil: 0 };
  return { failures, lockedUntil: now + Math.min(FIRST_WAIT_MS * 2 ** (failures - FREE_ATTEMPTS), MAX_WAIT_MS) };
}

/** 기기 시계를 앞으로 돌렸다가 되돌려도 최대 대기 시간보다 오래 막히지 않게 한다. */
export function attemptWaitMs(state: AttemptState, now: number) {
  return Math.max(0, Math.min(state.lockedUntil - now, MAX_WAIT_MS));
}

/** 사진 선택·공유처럼 사이가 직접 연 화면에서 돌아올 때는 바로 잠그지 않되, 오래 비우면 잠근다. */
export const EXTERNAL_FLOW_GRACE_MS = 5 * 60_000;

export function shouldLock(elapsedMs: number, timeout: LockTimeout, external: boolean) {
  const limit = timeout * 1000;
  return elapsedMs >= (external ? Math.max(limit, EXTERNAL_FLOW_GRACE_MS) : limit);
}

export function lockTimeoutLabel(timeout: LockTimeout) {
  return timeout === 0 ? '바로' : `${timeout / 60}분 뒤`;
}
