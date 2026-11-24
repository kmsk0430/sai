const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const ts = require('typescript');

const store = new Map();
let failReads = false;
const secureStore = {
  getItemAsync: async (key) => { if (failReads) throw new Error('keystore'); return store.get(key) ?? null; },
  setItemAsync: async (key, value) => { store.set(key, value); },
  deleteItemAsync: async (key) => { store.delete(key); },
};
const cryptoApi = {
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_, data) => crypto.createHash('sha256').update(data).digest('hex'),
  getRandomBytes: (count) => new Uint8Array(crypto.randomBytes(count)),
};
let marker = false;
const markerApi = { loadLockMarker: async () => marker, saveLockMarker: async (value) => { marker = value; } };
const modules = new Map();
function load(name) {
  if (name === 'expo-secure-store') return secureStore;
  if (name === 'expo-crypto') return cryptoApi;
  if (name === '@/features/lock/marker') return markerApi;
  if (!name.startsWith('@/')) return require(name);
  const filename = path.resolve(__dirname, '../src', `${name.slice(2)}.ts`);
  if (modules.has(filename)) return modules.get(filename).exports;
  const module = new Module(filename);
  modules.set(filename, module);
  module.filename = filename;
  module.require = load;
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return module.exports;
}
const pin = load('@/features/lock/pin');
const lock = load('@/features/lock/repository');
const { withExternalFlow, isExternalFlowActive } = load('@/features/lock/externalFlow');
const reset = () => { store.clear(); failReads = false; marker = false; };

test('비밀번호는 숫자 4자리만 허용', () => {
  for (const value of ['0000', '1234', '9876']) assert.equal(pin.isValidPin(value), true);
  for (const value of ['', '123', '12345', '12a4', ' 123', '１２３４']) assert.equal(pin.isValidPin(value), false);
});

test('5번째 실패부터 기다리고 최대 15분까지 늘어남', () => {
  let state = pin.NO_ATTEMPTS;
  for (let count = 1; count < 5; count++) {
    state = pin.recordFailure(state, 1000);
    assert.equal(pin.attemptWaitMs(state, 1000), 0);
  }
  state = pin.recordFailure(state, 1000);
  assert.equal(pin.attemptWaitMs(state, 1000), 30_000);
  assert.equal(pin.attemptWaitMs(state, 31_000), 0);
  state = pin.recordFailure(state, 31_000);
  assert.equal(pin.attemptWaitMs(state, 31_000), 60_000);
  for (let count = 0; count < 20; count++) state = pin.recordFailure(state, 0);
  assert.equal(pin.attemptWaitMs(state, 0), 15 * 60_000);
  // 시계를 되돌려도 최대 대기 시간보다 오래 막히지 않는다.
  assert.equal(pin.attemptWaitMs({ failures: 9, lockedUntil: 10 ** 12 }, 0), 15 * 60_000);
});

test('나간 시간과 설정에 따라 잠금, 사이가 연 화면은 5분까지 유예', () => {
  assert.equal(pin.shouldLock(0, 0, false), true);
  assert.equal(pin.shouldLock(59_999, 60, false), false);
  assert.equal(pin.shouldLock(60_000, 60, false), true);
  assert.equal(pin.shouldLock(299_999, 300, false), false);
  assert.equal(pin.shouldLock(0, 0, true), false);
  assert.equal(pin.shouldLock(120_000, 60, true), false);
  assert.equal(pin.shouldLock(pin.EXTERNAL_FLOW_GRACE_MS, 0, true), true);
  assert.equal(pin.lockTimeoutLabel(0), '바로');
  assert.equal(pin.lockTimeoutLabel(300), '5분 뒤');
});

test('사이가 연 화면은 끝나면 실패해도 표시를 해제', async () => {
  assert.equal(isExternalFlowActive(), false);
  const running = withExternalFlow(async () => { assert.equal(isExternalFlowActive(), true); return 1; });
  assert.equal(await running, 1);
  await assert.rejects(withExternalFlow(async () => { throw new Error('cancel'); }));
  assert.equal(isExternalFlowActive(), false);
});

test('꺼진 상태는 설정 없음, 켜면 원문 없이 저장하고 기본 설정 적용', async () => {
  reset();
  assert.equal(await lock.loadLockSettings(), null);
  assert.deepEqual(await lock.verifyPin('0000'), { ok: true });
  await assert.rejects(lock.savePin('12'));
  assert.deepEqual(await lock.savePin('1234'), { biometrics: false, timeout: 60, hideContent: true });
  const stored = store.get('sai.app-lock');
  assert.equal(stored.includes('1234'), false);
  assert.equal(JSON.parse(stored).hash.length, 64);
  assert.deepEqual(await lock.verifyPin('1234'), { ok: true });
});

test('틀린 횟수는 저장돼 이어지고, 기다리는 동안에는 맞는 비밀번호도 거절', async () => {
  reset();
  await lock.savePin('1234');
  for (let left = 4; left >= 1; left--) assert.deepEqual(await lock.verifyPin('0000', 1000), { ok: false, waitMs: 0, attemptsLeft: left });
  assert.deepEqual(await lock.verifyPin('0000', 1000), { ok: false, waitMs: 30_000, attemptsLeft: 0 });
  assert.equal(await lock.pinWaitMs(1000), 30_000);
  assert.deepEqual(await lock.verifyPin('1234', 2000), { ok: false, waitMs: 29_000, attemptsLeft: 0 });
  assert.deepEqual(await lock.verifyPin('1234', 31_000), { ok: true });
  assert.equal(await lock.pinWaitMs(31_000), 0);
  assert.deepEqual(await lock.verifyPin('0000', 40_000), { ok: false, waitMs: 0, attemptsLeft: 4 });
});

test('설정 변경과 비밀번호 변경은 서로를 유지하고, 끄면 모두 삭제', async () => {
  reset();
  await lock.savePin('1234');
  assert.deepEqual(await lock.updateLockSettings({ timeout: 0, biometrics: true }), { biometrics: true, timeout: 0, hideContent: true });
  await assert.rejects(lock.updateLockSettings({ timeout: 7 }));
  assert.deepEqual(await lock.verifyPin('1234'), { ok: true });
  await lock.verifyPin('0000');
  assert.deepEqual(await lock.savePin('4321'), { biometrics: true, timeout: 0, hideContent: true });
  assert.equal(store.has('sai.app-lock.attempts'), false);
  assert.equal((await lock.verifyPin('1234')).ok, false);
  assert.deepEqual(await lock.verifyPin('4321'), { ok: true });
  await lock.clearLock();
  assert.equal(store.size, 0);
  await assert.rejects(lock.updateLockSettings({ timeout: 60 }));
});

test('손상된 저장값은 잠금 없음으로, 읽기 실패는 오류로 구분', async () => {
  reset();
  for (const value of ['{', '{"version":2,"salt":"a","hash":"b"}', '{"version":1,"salt":"","hash":"b"}']) {
    store.set('sai.app-lock', value);
    assert.equal(await lock.loadLockSettings(), null);
  }
  store.set('sai.app-lock', JSON.stringify({ version: 1, salt: 'a', hash: 'b', timeout: 999 }));
  assert.deepEqual(await lock.loadLockSettings(), { biometrics: false, timeout: 60, hideContent: true });
  failReads = true;
  await assert.rejects(lock.loadLockSettings());
});

test('앱을 지웠다 다시 설치해 비밀번호만 사라지면 본인 확인이 필요한 상태로 구분', async () => {
  reset();
  assert.deepEqual(await lock.loadLockState(), { status: 'off' });
  await lock.savePin('1234');
  assert.equal(marker, true);
  assert.equal((await lock.loadLockState()).status, 'on');
  // "앱 데이터 유지"로 지웠다 다시 설치하면 기록 쪽 표시는 남고 Keystore로 암호화한 값만 사라진다.
  store.clear();
  assert.deepEqual(await lock.loadLockState(), { status: 'orphaned' });
  await lock.dismissOrphanedLock();
  assert.deepEqual(await lock.loadLockState(), { status: 'off' });

  // 표시를 남기기 전에 켠 잠금은 처음 읽을 때 표시를 채운다.
  await lock.savePin('1234'); marker = false;
  assert.equal((await lock.loadLockState()).status, 'on');
  assert.equal(marker, true);
  // 끄면 표시도 지워 다음 실행에서 본인 확인을 요구하지 않는다.
  await lock.clearLock();
  assert.equal(marker, false);
  assert.deepEqual(await lock.loadLockState(), { status: 'off' });
});
