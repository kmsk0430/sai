const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

let permission = { granted: false, canAskAgain: true };
let permissionRequests = 0;
let savedPreference;
let watch;
let removed = 0;
let watchResult;
let watchOptions;
let reverseResult = [];
let geocodeCalls = 0;
let lastKnown = null;
let currentPosition = async () => null;
let lastKnownOptions;
let currentOptions;
const locationApi = {
  Accuracy: { Balanced: 3, High: 4 },
  getLastKnownPositionAsync: async (options) => { lastKnownOptions = options; return lastKnown; },
  getCurrentPositionAsync: async (options) => { currentOptions = options; return currentPosition(); },
  getForegroundPermissionsAsync: async () => permission,
  requestForegroundPermissionsAsync: async () => { permissionRequests++; return permission; },
  watchPositionAsync: async (options, callback) => { watchOptions = options; watch = callback; return watchResult ?? { remove() { removed++; } }; },
  reverseGeocodeAsync: async () => { geocodeCalls++; return reverseResult; },
};
const modules = new Map();
function load(name) {
  if (name === 'expo-location') return locationApi;
  if (name === 'react-native') return { Platform: { OS: 'android' } };
  if (name === '@/features/settings/repository') return { saveCaptureLocation: async (value) => { savedPreference = value; } };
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
const { makePhotoInput } = load('@/features/photos/input');
const { readPhotoCoordinates } = load('@/features/photos/metadata');
const { configureCaptureLocation, createCaptureLocationSession } = load('@/features/photos/captureLocation');
const { formatPhotoAddress, lookupPhotoAddress } = load('@/features/places/photoAddress');
const { createPhotoPlaceController } = load('@/features/places/photoPlace');
const { findRecentPhoto, readCurrentCoordinates, RECENT_PHOTO_MS } = load('@/features/photos/recentPhotoLocation');
const { buildShareCard } = load('@/features/sharing/card');
const photo = (id, latitude = 37.5) => ({ id, relativePath: `${id}.jpg`, coordinates: { latitude, longitude: 127 } });
const flush = () => new Promise((resolve) => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}
function placeController(initialPlace) {
  let state;
  let calls = 0;
  const request = deferred();
  const controller = createPhotoPlaceController(initialPlace, (value) => { state = value; }, async () => { calls++; return request.promise; });
  return { controller, request, state: () => state, calls: () => calls };
}

test('갤러리 GPS가 없으면 좌표 없이, 제공된 GPS만 읽기', () => {
  const input = makePhotoInput({ uri: 'file:///sample.jpg', width: 10, height: 20 });
  assert.equal(input.coordinates, undefined);
  assert.equal(input.capturedAt, undefined);
  const withGps = makePhotoInput({ uri: 'file:///sample.jpg', exif: { GPSLatitude: [37, 30, 0], GPSLatitudeRef: 'N', GPSLongitude: [127, 0, 0], GPSLongitudeRef: 'E' } });
  assert.deepEqual(withGps.coordinates, { latitude: 37.5, longitude: 127 });
  assert.notEqual(input.id, withGps.id);
  assert.equal(readPhotoCoordinates({ GPSLatitude: 0, GPSLongitude: 0 }), undefined);
});

test('GPS 없음은 조회·안내 없음, 기존 기록을 열어도 조회 없음', () => {
  const { controller, calls, state } = placeController(undefined);
  assert.equal(calls(), 0);
  controller.photosAdded([{ id: 'plain', relativePath: 'plain.jpg' }]);
  assert.equal(calls(), 0);
  assert.equal(state(), undefined);
  controller.dispose();
});

test('첫 위치를 고정하고 뒤에 추가한 장소로 바꾸지 않음', async () => {
  const { controller, request, calls, state } = placeController(undefined);
  controller.photosAdded([photo('first'), photo('second', 35)]);
  controller.photosAdded([photo('third', 34)]);
  request.resolve({ status: 'found', address: '서울시 주소 12' }); await flush();
  assert.equal(calls(), 1);
  assert.equal(state().place.coordinates.latitude, 37.5);
  assert.equal(state().place.address, '서울시 주소 12');
  controller.dispose();
});

test('늦은 주소 응답이 직접 입력·제거·사진 제거·저장·화면 이탈을 덮어쓰지 않음', async () => {
  for (const action of ['manual', 'clear', 'remove', 'save', 'unmount']) {
    const { controller, request, state } = placeController(undefined);
    controller.photosAdded([photo('first')]);
    if (action === 'manual') controller.changePlace({ name: '직접 입력', source: 'manual' });
    if (action === 'clear') controller.changePlace(undefined);
    if (action === 'remove') controller.photoRemoved('first');
    if (action === 'save') controller.pause();
    if (action === 'unmount') controller.dispose();
    request.resolve({ status: 'found', address: '늦은 응답' }); await flush();
    assert.equal(state().place?.address, undefined);
    if (action === 'manual') assert.equal(state().place.name, '직접 입력');
    controller.dispose();
  }
});

test('기존 수동 장소는 새 사진을 추가해도 유지', () => {
  const { controller, calls } = placeController({ name: '기존 장소', source: 'manual' });
  controller.photosAdded([photo('first')]);
  assert.equal(calls(), 0);
  controller.dispose();
});

test('자동 조회 실패는 조용히 처리하고 명시적 재시도만 안내', async () => {
  let state;
  const controller = createPhotoPlaceController(undefined, (value) => { state = value; }, async () => ({ status: 'failed' }));
  controller.photosAdded([photo('first')]); await flush();
  assert.equal(state.notice, ''); assert.equal(state.canRetry, true);
  controller.retry(); await flush();
  assert.match(state.notice, /주소를 찾지 못했어요/);
  controller.dispose();
});

test('위치 저장 끄기는 권한 요청 없음, 허용 시 재요청 없음, 거절 시 꺼짐 보존', async () => {
  permissionRequests = 0;
  await configureCaptureLocation(false);
  assert.equal(permissionRequests, 0); assert.equal(savedPreference, false);
  permission = { granted: true, canAskAgain: true };
  assert.equal(await configureCaptureLocation(true), true);
  assert.equal(permissionRequests, 0);
  permission = { granted: false, canAskAgain: true };
  assert.equal(await configureCaptureLocation(true), false);
  assert.equal(permissionRequests, 1); assert.equal(savedPreference, false);
  permission = { granted: false, canAskAgain: false };
  await configureCaptureLocation(true);
  assert.equal(permissionRequests, 1);
});

test('주소 변환 추가 권한 요청 없음, 상세 주소 우선, 거절·오프라인 처리', async () => {
  permission = { granted: false, canAskAgain: true };
  const before = permissionRequests;
  assert.equal((await lookupPhotoAddress({ latitude: 37.4, longitude: 127 }, new AbortController().signal)).status, 'permission');
  assert.equal(permissionRequests, before);
  permission = { granted: true, canAskAgain: true };
  reverseResult = [{ formattedAddress: '서울특별시 중구 세종대로 110' }];
  const result = await lookupPhotoAddress({ latitude: 37.5663, longitude: 126.9779 }, new AbortController().signal);
  assert.equal(result.address, '서울특별시 중구 세종대로 110');
  const calls = geocodeCalls;
  await lookupPhotoAddress({ latitude: 37.5663, longitude: 126.9779 }, new AbortController().signal);
  assert.equal(geocodeCalls, calls);
  assert.equal(formatPhotoAddress({ isoCountryCode: 'KR', country: '대한민국', region: '서울특별시', city: '서울', district: '중구' }), '서울특별시 중구');
  const original = locationApi.reverseGeocodeAsync;
  locationApi.reverseGeocodeAsync = async () => { throw new Error('offline'); };
  assert.equal((await lookupPhotoAddress({ latitude: 36, longitude: 127 }, new AbortController().signal)).status, 'failed');
  locationApi.reverseGeocodeAsync = original;
});

test('촬영 당시의 최근 위치만 사용하고 종료 시 구독 해제', async () => {
  removed = 0; watchResult = undefined;
  const session = createCaptureLocationSession(); await flush();
  assert.equal(watchOptions.mayShowUserSettingsDialog, false);
  const now = Date.now();
  watch({ timestamp: now, coords: { latitude: 37.5, longitude: 127 } });
  assert.deepEqual(await session.read(now), { latitude: 37.5, longitude: 127 });
  session.stop(); assert.equal(removed, 1);
  assert.equal(await session.read(now), undefined);
});

test('오래되거나 촬영 후 늦은 위치는 제외하고 취소 시 대기 종료', async () => {
  const session = createCaptureLocationSession(); await flush();
  const now = Date.now();
  watch({ timestamp: now - 60_000, coords: { latitude: 37.5, longitude: 127 } });
  const pending = session.read(now);
  watch({ timestamp: now + 10_000, coords: { latitude: 37.5, longitude: 127 } });
  session.stop();
  assert.equal(await pending, undefined);
});

test('사진 파일에 넣을 위치는 기다리지 않고 그 시점에 아는 값만 사용', async () => {
  watch = undefined;
  const session = createCaptureLocationSession(); await flush();
  assert.equal(session.latest(10_000), undefined);
  watch({ timestamp: 9000, coords: { latitude: 37.5, longitude: 127 } });
  assert.deepEqual(session.latest(10_000), { latitude: 37.5, longitude: 127 });
  assert.equal(session.latest(40_000), undefined);
  session.stop();
  assert.equal(session.latest(10_000), undefined);
});

test('늦게 시작한 구독도 닫힌 카메라에 남기지 않음', async () => {
  const request = deferred(); watchResult = request.promise; removed = 0;
  const session = createCaptureLocationSession(); session.stop();
  request.resolve({ remove() { removed++; } }); await flush();
  assert.equal(removed, 1); watchResult = undefined;
});

test('방금 찍은 위치 없는 사진만 지금 위치 대상', () => {
  const now = Date.parse('2026-11-20T03:00:00.000Z');
  const at = (id, offset, coordinates) => ({ id, relativePath: `${id}.jpg`, capturedAt: new Date(now + offset).toISOString(), coordinates });
  assert.equal(findRecentPhoto([at('a', -60_000)], now).id, 'a');
  assert.equal(findRecentPhoto([at('a', -RECENT_PHOTO_MS)], now).id, 'a');
  assert.equal(findRecentPhoto([at('old', -RECENT_PHOTO_MS - 1)], now), undefined);
  assert.equal(findRecentPhoto([at('future', 5 * 60_000)], now), undefined);
  assert.equal(findRecentPhoto([at('old', -3_600_000), at('b', -30_000)], now).id, 'b');
  // 촬영 시각이 없거나, 함께 고른 사진에 좌표가 있으면 지금 위치를 쓰지 않는다.
  assert.equal(findRecentPhoto([{ id: 'none', relativePath: 'none.jpg' }, { id: 'bad', relativePath: 'bad.jpg', capturedAt: 'x' }], now), undefined);
  assert.equal(findRecentPhoto([at('a', -60_000), at('gps', -3_600_000, { latitude: 37.5, longitude: 127 })], now), undefined);
});

test('지금 위치는 자동 모드에서 권한을 묻지 않고, 최근 위치를 우선 사용', async () => {
  permissionRequests = 0; lastKnown = null; currentOptions = undefined;
  permission = { granted: false, canAskAgain: true };
  assert.deepEqual(await readCurrentCoordinates(false), { status: 'permission' });
  assert.equal(permissionRequests, 0);
  assert.deepEqual(await readCurrentCoordinates(true), { status: 'permission' });
  assert.equal(permissionRequests, 1);
  permission = { granted: false, canAskAgain: false };
  await readCurrentCoordinates(true);
  assert.equal(permissionRequests, 1);

  permission = { granted: true, canAskAgain: true };
  lastKnown = { coords: { latitude: 37.5, longitude: 127 } };
  assert.deepEqual(await readCurrentCoordinates(false), { status: 'found', coordinates: { latitude: 37.5, longitude: 127 } });
  assert.equal(currentOptions, undefined);
  assert.deepEqual(lastKnownOptions, { maxAge: 120_000, requiredAccuracy: 200 });

  lastKnown = null;
  currentPosition = async () => ({ coords: { latitude: 35.1, longitude: 129 } });
  assert.deepEqual(await readCurrentCoordinates(false), { status: 'found', coordinates: { latitude: 35.1, longitude: 129 } });
  assert.equal(currentOptions.mayShowUserSettingsDialog, false);
  assert.equal(currentOptions.accuracy, 4);
  currentPosition = async () => ({ coords: { latitude: 0, longitude: 0 } });
  assert.deepEqual(await readCurrentCoordinates(false), { status: 'failed' });
  currentPosition = async () => { throw new Error('unavailable'); };
  assert.deepEqual(await readCurrentCoordinates(false), { status: 'failed' });
});

test('장소가 정해졌거나 기준 사진이 있으면 지금 위치를 받지 않음', async () => {
  const empty = placeController();
  assert.equal(empty.controller.acceptsPhotoLocation(), true);
  empty.controller.photosAdded([{ id: 'plain', relativePath: 'plain.jpg' }]);
  assert.equal(empty.controller.acceptsPhotoLocation(), true);
  empty.controller.photosAdded([photo('gps')]);
  assert.equal(empty.controller.acceptsPhotoLocation(), false);
  empty.controller.dispose();
  const existing = placeController({ name: '카페', source: 'manual' });
  assert.equal(existing.controller.acceptsPhotoLocation(), false);
  existing.controller.dispose();
  const removed = placeController();
  removed.controller.changePlace(undefined);
  assert.equal(removed.controller.acceptsPhotoLocation(), false);
  removed.controller.dispose();
});

test('공유 카드에 좌표·촬영 시각 전달하지 않음', () => {
  const record = { id: '1', memo: '한 줄', occurredAt: new Date().toISOString(), photos: [photo('first')],
    place: { name: '가게', address: '비공개 주소', coordinates: { latitude: 37.5, longitude: 127 }, source: 'estimated' } };
  const card = buildShareCard(record, { photo: true, memo: true, place: false, address: false });
  assert.equal(card.address, ''); assert.equal(card.place, '');
  assert.deepEqual(card.photo, { id: 'first', relativePath: 'first.jpg' });
  assert.equal(JSON.stringify(card).includes('latitude'), false);
});

test('장소 텍스트는 공개한 항목만 담고 지도 링크는 공개 주소로 구성', () => {
  const { buildPlaceShareText } = load('@/features/sharing/placeText');
  const address = '서울시 종로구 #10 & 별관, 2층 🏠';
  const record = {
    memo: '비공개 메모', photos: [photo('private')], occurredAt: '2026-11-18T00:00:00Z',
    place: { name: '카페', address, coordinates: { latitude: 37.5, longitude: 127 }, providerPlaceId: 'private-id' },
  };
  const text = (place, address) => buildPlaceShareText(buildShareCard(record, { photo: true, memo: true, place, address }));
  assert.deepEqual(text(false, false), { message: '', mapLink: '' });
  assert.deepEqual(text(true, false), { message: '카페', mapLink: '' });
  const addressOnly = text(false, true);
  const link = new URL(addressOnly.mapLink);
  assert.equal(link.searchParams.get('query'), address);
  assert.deepEqual([...link.searchParams.keys()], ['api', 'query']);
  assert.equal(addressOnly.message, `${address}\n${addressOnly.mapLink}`);
  assert.equal(text(true, true).message, `카페\n${addressOnly.message}`);
  assert.equal(buildPlaceShareText({ place: '', address: '㋡'.repeat(250) }).mapLink, '');
  assert.equal(new URL(buildPlaceShareText({ place: '', address: '\uD800' }).mapLink).searchParams.get('query'), '\uFFFD');
});
