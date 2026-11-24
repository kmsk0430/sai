import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { loadLockMarker, saveLockMarker } from '@/features/lock/marker';
import { attemptWaitMs, DEFAULT_LOCK_SETTINGS, FREE_ATTEMPTS, isLockTimeout, isValidPin, NO_ATTEMPTS, recordFailure, type AttemptState, type LockSettings } from '@/features/lock/pin';

/**
 * 잠금 여부와 PIN을 모두 SecureStore 한 항목에 둔다. SecureStore는 Android 자동 백업에서 빠지고 앱 삭제 시
 * 지워지므로, 잠금 여부만 SQLite에 두면 복원 뒤 PIN 없이 잠금만 켜져 영영 열지 못할 수 있다.
 */
const LOCK_KEY = 'sai.app-lock';
const ATTEMPTS_KEY = 'sai.app-lock.attempts';

interface StoredLock extends LockSettings { version: 1; salt: string; hash: string }

function parseLock(raw: string | null): StoredLock | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredLock>;
    if (value.version !== 1 || typeof value.salt !== 'string' || typeof value.hash !== 'string' || !value.salt || !value.hash) return null;
    return { version: 1, salt: value.salt, hash: value.hash, biometrics: value.biometrics === true,
      timeout: isLockTimeout(value.timeout) ? value.timeout : DEFAULT_LOCK_SETTINGS.timeout, hideContent: value.hideContent !== false };
  } catch { return null; }
}

async function readLock() {
  return parseLock(await SecureStore.getItemAsync(LOCK_KEY));
}

function settingsOf(lock: StoredLock): LockSettings {
  return { biometrics: lock.biometrics, timeout: lock.timeout, hideContent: lock.hideContent };
}

/**
 * 4자리 PIN은 경우의 수가 1만 개라 해시를 느리게 만들어도 값이 유출되면 지킬 수 없다. 보호는 Keystore
 * 암호화와 시도 제한이 맡고, 해시는 원문을 그대로 두지 않기 위한 것이다.
 */
function hashPin(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

/** 꺼져 있으면 null. 저장소를 읽지 못하면 던진다. */
export async function loadLockSettings(): Promise<LockSettings | null> {
  const lock = await readLock();
  return lock ? settingsOf(lock) : null;
}

/** orphaned는 잠금을 켠 적이 있는데 비밀번호만 사라진 상태다. 앱을 지웠다 다시 설치하며 데이터를 남긴 경우에 생긴다. */
export type LockState = { status: 'off' } | { status: 'on'; settings: LockSettings } | { status: 'orphaned' };

export async function loadLockState(): Promise<LockState> {
  const lock = await readLock();
  const marked = await loadLockMarker();
  if (!lock) return marked ? { status: 'orphaned' } : { status: 'off' };
  // 표시를 남기기 전 빌드에서 켠 잠금도 같은 보호를 받게 한다.
  if (!marked) await saveLockMarker(true);
  return { status: 'on', settings: settingsOf(lock) };
}

/** 본인 확인을 마친 뒤 사라진 잠금의 흔적을 지운다. */
export async function dismissOrphanedLock() {
  await clearLock();
}

/** 새로 켜거나 PIN을 바꾼다. 기존 설정은 유지하고 실패 횟수는 초기화한다. */
export async function savePin(pin: string): Promise<LockSettings> {
  if (!isValidPin(pin)) throw new Error('비밀번호는 숫자 4자리여야 해요.');
  const settings = await loadLockSettings() ?? DEFAULT_LOCK_SETTINGS;
  const salt = Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const lock: StoredLock = { version: 1, salt, hash: await hashPin(pin, salt), ...settings };
  // 표시를 먼저 남긴다. 비밀번호 저장이 실패해도 다음 실행에서 본인 확인을 거치게 되어 열린 채로 남지 않는다.
  await saveLockMarker(true);
  await SecureStore.setItemAsync(LOCK_KEY, JSON.stringify(lock));
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
  return settings;
}

export async function updateLockSettings(changes: Partial<LockSettings>): Promise<LockSettings> {
  const lock = await readLock();
  if (!lock) throw new Error('앱 잠금이 꺼져 있어요.');
  const next: StoredLock = { ...lock, ...changes };
  if (!isLockTimeout(next.timeout)) throw new Error('지원하지 않는 잠금 시간이에요.');
  await SecureStore.setItemAsync(LOCK_KEY, JSON.stringify(next));
  return settingsOf(next);
}

export async function clearLock() {
  await SecureStore.deleteItemAsync(LOCK_KEY);
  await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
  await saveLockMarker(false);
}

async function readAttempts(): Promise<AttemptState> {
  try {
    const value = JSON.parse(await SecureStore.getItemAsync(ATTEMPTS_KEY) ?? 'null') as Partial<AttemptState> | null;
    return value && Number.isSafeInteger(value.failures) && Number.isFinite(value.lockedUntil)
      ? { failures: value.failures!, lockedUntil: value.lockedUntil! } : NO_ATTEMPTS;
  } catch { return NO_ATTEMPTS; }
}

export async function pinWaitMs(now = Date.now()) {
  return attemptWaitMs(await readAttempts(), now);
}

export type PinCheck = { ok: true } | { ok: false; waitMs: number; attemptsLeft: number };

/** 앱을 다시 켜도 실패 횟수가 이어지도록 저장한다. 기다리는 동안에는 맞는 PIN도 받지 않는다. */
export async function verifyPin(pin: string, now = Date.now()): Promise<PinCheck> {
  const lock = await readLock();
  if (!lock) return { ok: true };
  const attempts = await readAttempts();
  const waiting = attemptWaitMs(attempts, now);
  if (waiting > 0) return { ok: false, waitMs: waiting, attemptsLeft: 0 };
  if (isValidPin(pin) && await hashPin(pin, lock.salt) === lock.hash) {
    await SecureStore.deleteItemAsync(ATTEMPTS_KEY);
    return { ok: true };
  }
  const next = recordFailure(attempts, now);
  await SecureStore.setItemAsync(ATTEMPTS_KEY, JSON.stringify(next));
  return { ok: false, waitMs: attemptWaitMs(next, now), attemptsLeft: Math.max(0, FREE_ATTEMPTS - next.failures) };
}
