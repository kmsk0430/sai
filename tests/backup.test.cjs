// Expo 파일 API를 실제 임시 파일로, SQLite API를 실제 SQLite로 대체한다.
// UI 모킹 대신 운영 백업/복원 코드의 파일 처리와 트랜잭션 결과를 검사한다.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const Module = require('node:module');
const ts = require('typescript');
const { unzipSync, zipSync } = require('fflate');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-backup-test-'));
const sourceRoot = path.resolve(__dirname, '../src');
let freeSpace = 10_000_000_000;
let selection;
let failInsert = false;
let failAfterCommit = false;
let failCopy = false;
let failOnboardingWrite = false;
let permission = { granted: false, canAskAgain: true };
let requestedPermission = { granted: false, canAskAgain: true };
let permissionRequests = 0;
let failPermission = false;
let failThemeWrite = false;
let failFavoriteWrite = false;

class Entry {
  constructor(...parts) {
    const strings = parts.map((part) => part instanceof Entry ? part.path : String(part));
    this.path = strings[0].startsWith('file:') ? fileURLToPath(strings[0]) : strings[0];
    this.path = path.join(this.path, ...strings.slice(1));
  }
  get uri() { return pathToFileURL(this.path).href; }
  get name() { return path.basename(this.path); }
  get exists() { return fs.existsSync(this.path); }
  delete() { fs.rmSync(this.path, { recursive: true }); }
}
class Directory extends Entry {
  create(options = {}) { fs.mkdirSync(this.path, { recursive: !!(options.intermediates || options.idempotent) }); }
  list() { return fs.readdirSync(this.path, { withFileTypes: true }).map((item) => item.isDirectory() ? new Directory(this, item.name) : new File(this, item.name)); }
}
class File extends Entry {
  get size() { return this.exists ? fs.statSync(this.path).size : 0; }
  get md5() { return this.exists ? createHash('md5').update(fs.readFileSync(this.path)).digest('hex') : null; }
  create() { fs.closeSync(fs.openSync(this.path, 'wx')); }
  async write(data) { fs.writeFileSync(this.path, data); }
  async text() { return fs.readFileSync(this.path, 'utf8'); }
  async copy(destination) {
    if (failCopy) throw new Error('injected copy failure');
    fs.copyFileSync(this.path, destination.path, fs.constants.COPYFILE_EXCL);
  }
  open(mode) {
    const fd = fs.openSync(this.path, mode === 'read' ? 'r' : 'r+');
    const handle = {
      offset: 0,
      readBytes: async (length) => {
        const data = Buffer.alloc(length);
        const count = fs.readSync(fd, data, 0, length, handle.offset);
        handle.offset += count;
        return new Uint8Array(data.subarray(0, count));
      },
      writeBytesSync: (bytes) => { fs.writeSync(fd, bytes, 0, bytes.length, handle.offset); handle.offset += bytes.length; },
      writeBytes: async (bytes) => handle.writeBytesSync(bytes),
      close: () => fs.closeSync(fd),
    };
    return handle;
  }
}
const Paths = { cache: new Directory(root, 'cache'), document: new Directory(root, 'documents'), get availableDiskSpace() { return freeSpace; } };
Paths.cache.create(); Paths.document.create();
const sqlite = new DatabaseSync(path.join(root, 'test.db'));
sqlite.exec(`CREATE TABLE records (
  id INTEGER PRIMARY KEY AUTOINCREMENT, memo TEXT NOT NULL, occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, photos_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(photos_json)),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK(is_favorite IN (0, 1)),
  place_json TEXT CHECK(place_json IS NULL OR json_valid(place_json)),
  CHECK(length(trim(memo)) > 0 OR json_array_length(photos_json) > 0)
); CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);`);
const database = {
  getAllAsync: async (sql, ...args) => sqlite.prepare(sql).all(...args),
  getFirstAsync: async (sql, ...args) => sqlite.prepare(sql).get(...args) ?? null,
  runAsync: async (sql, ...args) => {
    if (failFavoriteWrite && sql.startsWith('UPDATE records SET is_favorite')) throw new Error('injected favorite failure');
    if (failInsert && sql.startsWith('INSERT INTO records')) throw new Error('injected DB failure');
    if (failOnboardingWrite && sql.startsWith('INSERT INTO settings') && args[0] === 'onboarding-completed') throw new Error('injected onboarding failure');
    if (failThemeWrite && sql.startsWith('INSERT INTO settings') && args[0] === 'appearance-mode') throw new Error('injected appearance failure');
    const result = sqlite.prepare(sql).run(...args);
    return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
  },
  withExclusiveTransactionAsync: async (operation) => {
    sqlite.exec('BEGIN');
    try { await operation(database); sqlite.exec('COMMIT'); }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    if (failAfterCommit) throw new Error('injected connection close failure after commit');
  },
};
const modules = new Map();
function load(name) {
  if (name === 'expo-file-system') return { File, Directory, Paths, FileMode: { ReadOnly: 'read', WriteOnly: 'write' } };
  if (name === 'expo-document-picker') return { getDocumentAsync: async () => selection ?? { canceled: true } };
  if (name === 'expo-location') return {
    getForegroundPermissionsAsync: async () => { if (failPermission) throw new Error('permission unavailable'); return permission; },
    requestForegroundPermissionsAsync: async () => { permissionRequests++; return requestedPermission; },
  };
  if (name === '@/constants/typography') return { DEFAULT_TYPOGRAPHY: 'gowun-batang', isTypographyId: (value) => ['pretendard', 'gowun-batang'].includes(value) };
  if (name === '@/lib/database') return { getDatabase: async () => database };
  if (!name.startsWith('@/')) return require(name);
  const filename = path.join(sourceRoot, `${name.slice(2)}.ts`);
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
const backup = load('@/features/backup/repository');
const { validateManifest } = load('@/features/backup/manifest');
const records = load('@/features/records/repository');
const browse = load('@/features/records/browse');
const onboarding = load('@/features/onboarding/repository');
const settings = load('@/features/settings/repository');
const { lightTheme, darkTheme, resolveColorScheme } = load('@/constants/theme');
const noop = () => {};
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=', 'base64');
const at = '2020-01-02T04:14:00.000Z';

function reset() {
  sqlite.exec("DELETE FROM records; DELETE FROM sqlite_sequence; DELETE FROM settings; INSERT INTO settings VALUES ('typography-preset', 'pretendard')");
  for (const dir of [Paths.cache, Paths.document]) { fs.rmSync(dir.path, { recursive: true, force: true }); dir.create(); }
  failAfterCommit = false;
  selection = undefined; freeSpace = 10_000_000_000; failInsert = false; failCopy = false;
  failOnboardingWrite = false; permissionRequests = 0; failPermission = false;
  failThemeWrite = false; failFavoriteWrite = false;
  permission = { granted: false, canAskAgain: true }; requestedPermission = { granted: false, canAskAgain: true };
  new Directory(Paths.document, 'photos').create();
}
async function seed() {
  reset();
  fs.writeFileSync(path.join(Paths.document.path, 'photos', 'original.png'), image);
  await database.runAsync('INSERT INTO records (id, memo, occurred_at, created_at, updated_at, photos_json, place_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
    7, '한글 · 줄바꿈\n바닷가 🌊', at, at, at,
    JSON.stringify([{ id: 'photo-1', relativePath: 'original.png', width: 1, height: 1, capturedAt: at, coordinates: { latitude: 37.5, longitude: 127 } }]),
    JSON.stringify({ name: '산책길', address: '서울 어딘가', source: 'manual' }));
  sqlite.exec("UPDATE sqlite_sequence SET seq = 80 WHERE name = 'records'");
  return backup.createBackup(noop);
}
function select(file) {
  const copy = new File(Paths.cache, 'picked.zip');
  fs.copyFileSync(file.path, copy.path);
  selection = { canceled: false, assets: [{ uri: copy.uri }] };
}
function changedZip(file, modify) {
  const entries = unzipSync(fs.readFileSync(file.path));
  modify(entries);
  const output = new File(Paths.cache, 'modified.zip');
  fs.writeFileSync(output.path, zipSync(entries, { level: 0 }));
  return output;
}

test('사진·한글·날짜·장소·좌표 왕복, ID/순번 보존, 반복 복원 중복 없음', async () => {
  const file = await seed();
  const entries = unzipSync(fs.readFileSync(file.path));
  assert.deepEqual(Buffer.from(entries['photos/original.png']), image);
  assert.equal(JSON.parse(Buffer.from(entries['manifest.json']).toString()).records[0].id, '7');
  select(file);
  const prepared = await backup.prepareBackup(noop);
  assert.equal(prepared.currentRecordCount, 1);
  await records.createRecord({ memo: '백업 이후 글', photos: [] });
  await backup.restoreBackup(prepared, noop);
  let result = await records.listRecords(100);
  assert.equal(result.length, 1);
  assert.equal(result[0].memo, '한글 · 줄바꿈\n바닷가 🌊');
  assert.equal(result[0].occurredAt, at);
  assert.equal(result[0].createdAt, at);
  assert.equal(result[0].updatedAt, at);
  assert.equal(result[0].place.address, '서울 어딘가');
  assert.equal(result[0].photos[0].coordinates.latitude, 37.5);
  assert.deepEqual(fs.readFileSync(new File(Paths.document, 'photos', result[0].photos[0].relativePath).path), image);
  await backup.restoreBackup(prepared, noop);
  assert.equal((await records.listRecords(100)).length, 1);
  assert.equal(await records.createRecord({ memo: '새 글', photos: [] }), '81');
  assert.equal(sqlite.prepare('SELECT value FROM settings').get().value, 'pretendard');
});

test('새 설치처럼 빈 DB에서도 사진 포함 복원', async () => {
  const file = await seed(); select(file);
  const prepared = await backup.prepareBackup(noop);
  sqlite.exec('DELETE FROM records');
  fs.rmSync(path.join(Paths.document.path, 'photos'), { recursive: true });
  await backup.restoreBackup(prepared, noop);
  assert.equal((await records.getRecord('7')).memo, '한글 · 줄바꿈\n바닷가 🌊');
  assert.equal(new Directory(Paths.document, 'photos').list().length, 1);
});

test('가져오기 취소와 검사 후 취소는 DB·사진을 바꾸지 않음', async () => {
  const file = await seed();
  assert.equal(await backup.prepareBackup(noop), null);
  select(file); const prepared = await backup.prepareBackup(noop);
  backup.discardBackup(prepared.directory);
  assert.equal((await records.listRecords(100)).length, 1);
  assert.equal(new File(Paths.document, 'photos', 'original.png').exists, true);
});

test('손상 사진, 누락 사진, 지원하지 않는 버전, 중복 ID를 거절', async () => {
  const file = await seed();
  const changes = [
    (entries) => { entries['photos/original.png'][0] ^= 1; },
    (entries) => { delete entries['photos/original.png']; },
    (entries) => { const m = JSON.parse(Buffer.from(entries['manifest.json']).toString()); m.version = 999; entries['manifest.json'] = Buffer.from(JSON.stringify(m)); },
    (entries) => { const m = JSON.parse(Buffer.from(entries['manifest.json']).toString()); m.records.push(m.records[0]); entries['manifest.json'] = Buffer.from(JSON.stringify(m)); },
  ];
  for (const change of changes) {
    select(changedZip(file, change));
    await assert.rejects(backup.prepareBackup(noop));
    assert.equal((await records.listRecords(100)).length, 1);
    assert.equal(new File(Paths.document, 'photos', 'original.png').exists, true);
  }
});

test('경로 탈출·중복 ZIP 엔트리·잘린 ZIP·과대 파일을 차단', async () => {
  const file = await seed();
  select(changedZip(file, (entries) => { entries['../escaped.png'] = image; }));
  await assert.rejects(backup.prepareBackup(noop));
  // 동일한 길이의 이름으로 덮어 두 엔트리 이름을 같게 만든다.
  const duplicated = zipSync({ 'manifest.json': Buffer.from('{}'), 'manifesx.json': Buffer.from('{}') }, { level: 0 });
  const duplicateFile = new File(Paths.cache, 'duplicate.zip');
  fs.writeFileSync(duplicateFile.path, Buffer.from(duplicated).toString('latin1').replaceAll('manifesx.json', 'manifest.json'), 'latin1');
  select(duplicateFile); await assert.rejects(backup.prepareBackup(noop));
  const truncated = new File(Paths.cache, 'truncated.zip');
  fs.writeFileSync(truncated.path, fs.readFileSync(file.path).subarray(0, -10));
  select(truncated); await assert.rejects(backup.prepareBackup(noop));
  const manifest = JSON.parse(Buffer.from(unzipSync(fs.readFileSync(file.path))['manifest.json']).toString());
  manifest.files[0].size = 100 * 1024 * 1024 + 1;
  assert.throws(() => validateManifest(manifest));
  assert.equal(fs.existsSync(path.join(root, 'escaped.png')), false);
});

test('사진 누락·DB 연결 손상·용량 부족이면 백업 성공 파일을 만들지 않음', async () => {
  await seed();
  new File(Paths.document, 'photos', 'original.png').delete();
  await assert.rejects(backup.createBackup(noop));
  sqlite.exec("UPDATE records SET place_json = '{\"name\":12,\"source\":\"manual\"}'");
  await assert.rejects(backup.createBackup(noop));
  await seed(); freeSpace = 0;
  await assert.rejects(backup.createBackup(noop), /저장 공간/);
});

test('복사 실패·DB 반영 실패 때 기존 기록과 사진을 보존하고 새 파일 정리', async () => {
  const file = await seed(); select(file);
  const prepared = await backup.prepareBackup(noop);
  await records.createRecord({ memo: '보존할 기록', photos: [] });
  for (const kind of ['copy', 'database']) {
    failCopy = kind === 'copy'; failInsert = kind === 'database';
    await assert.rejects(backup.restoreBackup(prepared, noop));
    failCopy = false; failInsert = false;
    assert.equal((await records.listRecords(100)).length, 2);
    assert.deepEqual(new Directory(Paths.document, 'photos').list().map((file) => file.name), ['original.png']);
  }
});

test('백업 중 들어온 기록 저장은 백업이 끝난 뒤 실행', async () => {
  await seed();
  let created;
  const file = await backup.createBackup(() => { created ??= records.createRecord({ memo: '동시에 저장', photos: [] }); });
  await created;
  const manifest = JSON.parse(Buffer.from(unzipSync(fs.readFileSync(file.path))['manifest.json']).toString());
  assert.equal(manifest.records.length, 1);
  assert.equal((await records.listRecords(100)).length, 2);
});

test('빈 백업도 복원 가능하며 글꼴 설정 유지', async () => {
  reset(); const file = await backup.createBackup(noop); select(file);
  const prepared = await backup.prepareBackup(noop);
  await records.createRecord({ memo: '교체할 글', photos: [] });
  await backup.restoreBackup(prepared, noop);
  assert.equal((await records.listRecords(100)).length, 0);
  assert.equal(sqlite.prepare('SELECT value FROM settings').get().value, 'pretendard');
});

test('256KiB보다 큰 사진을 여러 조각으로 내보내고 복원', async () => {
  await seed();
  const bytes = Buffer.concat([image, Buffer.alloc(1_100_000, 42)]);
  fs.writeFileSync(new File(Paths.document, 'photos', 'original.png').path, bytes);
  const file = await backup.createBackup(noop); select(file);
  const prepared = await backup.prepareBackup(noop);
  await backup.restoreBackup(prepared, noop);
  const record = await records.getRecord('7');
  assert.deepEqual(fs.readFileSync(new File(Paths.document, 'photos', record.photos[0].relativePath).path), bytes);
});

test('검사 후 저장 공간이 부족해져도 기존 기록은 보존', async () => {
  const file = await seed(); select(file);
  const prepared = await backup.prepareBackup(noop);
  freeSpace = 0;
  await assert.rejects(backup.restoreBackup(prepared, noop), /저장 공간/);
  assert.equal((await records.getRecord('7')).photos[0].relativePath, 'original.png');
  assert.deepEqual(new Directory(Paths.document, 'photos').list().map((item) => item.name), ['original.png']);
});

test('과거 촬영 시각은 기록 날짜를 바꾸지 않고 수정 시 기존 날짜 유지', async () => {
  reset();
  const source = new File(Paths.cache, 'camera.jpg');
  await source.write(image);
  const photo = { id: 'dated', relativePath: 'dated.jpg', sourceUri: source.uri, capturedAt: at, coordinates: { latitude: 37.5, longitude: 127 } };
  const before = Date.now();
  const id = await records.createRecord({ memo: '사진 날짜와 별개', photos: [photo] });
  const record = await records.getRecord(id);
  assert.ok(Date.parse(record.occurredAt) >= before);
  assert.equal(record.photos[0].capturedAt, at);
  await records.updateRecord(id, { memo: '글 수정', photos: record.photos });
  assert.equal((await records.getRecord(id)).occurredAt, record.occurredAt);
});

test('첫 안내 건너뛰기는 권한 조회 없이 완료·꺼짐을 저장하고 기존 기록 보존', async () => {
  await seed();
  assert.equal(await onboarding.hasCompletedOnboarding(), false);
  failPermission = true;
  await onboarding.completeOnboarding(false);
  assert.equal(permissionRequests, 0);
  assert.equal(await onboarding.hasCompletedOnboarding(), true);
  assert.equal(await settings.loadCaptureLocation(), false);
  assert.equal((await records.getRecord('7')).memo, '한글 · 줄바꿈\n바닷가 🌊');
  assert.equal(new File(Paths.document, 'photos', 'original.png').exists, true);
});

test('첫 안내 위치 허용·거절·이미 허용된 권한·권한 서비스 실패 처리', async () => {
  for (const decision of ['allow', 'deny', 'already', 'unavailable']) {
    reset();
    requestedPermission = { granted: decision === 'allow', canAskAgain: true };
    permission = { granted: decision === 'already', canAskAgain: true };
    failPermission = decision === 'unavailable';
    await onboarding.completeOnboarding(true);
    assert.equal(await onboarding.hasCompletedOnboarding(), true);
    assert.equal(await settings.loadCaptureLocation(), decision === 'allow' || decision === 'already');
    assert.equal(permissionRequests, decision === 'already' || decision === 'unavailable' ? 0 : 1);
  }
});

test('첫 안내의 갤러리 사진 위치 선택은 함께 저장하고, 넘기지 않으면 기존 선택 유지', async () => {
  reset();
  assert.equal(await settings.loadGalleryLocation(), false);
  await onboarding.completeOnboarding(false, true);
  assert.equal(await settings.loadGalleryLocation(), true);
  assert.equal(await settings.loadCaptureLocation(), false);
  await onboarding.completeOnboarding(false);
  assert.equal(await settings.loadGalleryLocation(), true);
  await onboarding.completeOnboarding(false, false);
  assert.equal(await settings.loadGalleryLocation(), false);
  reset(); failOnboardingWrite = true;
  await assert.rejects(onboarding.completeOnboarding(false, true));
  assert.equal(await settings.loadGalleryLocation(), false);
  failOnboardingWrite = false;
});

test('촬영 사진의 갤러리 저장은 기본 켜짐이고 선택을 보존', async () => {
  reset();
  assert.equal(await settings.loadCameraGallerySave(), true);
  await settings.saveCameraGallerySave(false);
  assert.equal(await settings.loadCameraGallerySave(), false);
  await settings.saveCameraGallerySave(true);
  assert.equal(await settings.loadCameraGallerySave(), true);
});

test('첫 안내 저장 실패 시 두 설정을 함께 롤백하고 재시도 가능', async () => {
  reset(); await settings.saveCaptureLocation(true);
  failOnboardingWrite = true;
  await assert.rejects(onboarding.completeOnboarding(false));
  assert.equal(await onboarding.hasCompletedOnboarding(), false);
  assert.equal(await settings.loadCaptureLocation(), true);
  failOnboardingWrite = false;
  await onboarding.completeOnboarding(false);
  assert.equal(await onboarding.hasCompletedOnboarding(), true);
  assert.equal(await settings.loadCaptureLocation(), false);
});

test('기록 복원은 첫 안내 완료 상태와 촬영 위치 설정을 덮어쓰지 않음', async () => {
  const file = await seed(); select(file);
  const prepared = await backup.prepareBackup(noop);
  await onboarding.completeOnboarding(false);
  await settings.saveCaptureLocation(true);
  await settings.saveThemeMode('dark');
  assert.equal(await settings.loadRecentPhotoLocation(), 'ask');
  await assert.rejects(settings.saveRecentPhotoLocation('on'));
  await settings.saveRecentPhotoLocation('auto');
  await backup.restoreBackup(prepared, noop);
  assert.equal(await onboarding.hasCompletedOnboarding(), true);
  assert.equal(await settings.loadCaptureLocation(), true);
  assert.equal(await settings.loadThemeMode(), 'dark');
  assert.equal(await settings.loadRecentPhotoLocation(), 'auto');
});

test('화면 모드 기본값·저장·잘못된 값 복구와 시스템 변경 해석', async () => {
  reset();
  assert.equal(await settings.loadThemeMode(), 'system');
  for (const value of ['system', 'light', 'dark']) {
    await settings.saveThemeMode(value);
    assert.equal(await settings.loadThemeMode(), value);
  }
  await assert.rejects(settings.saveThemeMode('unknown'));
  assert.equal(await settings.loadThemeMode(), 'dark');
  sqlite.exec("UPDATE settings SET value = 'unknown' WHERE key = 'appearance-mode'");
  assert.equal(await settings.loadThemeMode(), 'system');
  assert.equal(resolveColorScheme('system', 'dark'), 'dark');
  assert.equal(resolveColorScheme('system', 'light'), 'light');
  assert.equal(resolveColorScheme('system', null), 'light');
  assert.equal(resolveColorScheme('dark', 'light'), 'dark');
  assert.equal(resolveColorScheme('light', 'dark'), 'light');
});

test('화면 모드 저장 실패 시 이전 선택과 기록 유지', async () => {
  await seed();
  await settings.saveThemeMode('light');
  failThemeWrite = true;
  await assert.rejects(settings.saveThemeMode('dark'));
  assert.equal(await settings.loadThemeMode(), 'light');
  assert.equal((await records.getRecord('7')).memo, '한글 · 줄바꿈\n바닷가 🌊');
});

test('라이트·다크 공통 토큰과 핵심 글자·버튼의 명암 대비', () => {
  function luminance(hex) {
    const channels = hex.slice(1).match(/../g).map((value) => parseInt(value, 16) / 255)
      .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  function contrast(a, b) {
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }
  assert.deepEqual(Object.keys(lightTheme.colors).sort(), Object.keys(darkTheme.colors).sort());
  for (const theme of [lightTheme, darkTheme]) {
    for (const role of ['ink', 'muted', 'date', 'subtle', 'navMuted', 'back', 'dateLabel', 'metadata', 'attachment', 'hint', 'dateDetail', 'action', 'danger']) {
      assert.ok(contrast(theme.colors[role], theme.colors.paper) >= 4.5, `${role} on paper`);
    }
    assert.ok(contrast(theme.colors.onOlive, theme.colors.olive) >= 4.5);
  }
  for (const role of ['muted', 'hint', 'error', 'action']) {
    assert.ok(contrast(darkTheme.colors[role], darkTheme.colors.paper) >= 4.5, role);
    assert.ok(contrast(darkTheme.colors[role], darkTheme.colors.surface) >= 4.5, `${role} on surface`);
  }
});

test('메모·장소 이름·주소 검색과 여러 단어, 특수문자 검색', async () => {
  await seed();
  await records.createRecord({ memo: "100%_확인 \\ path ' OR 1=1 --", photos: [], occurredAt: at });
  const search = (text) => records.searchRecords({ text, favoritesOnly: false, limit: 50 });
  for (const text of ['한글', '산책길', '서울 어딘가', '한글 서울', '🌊']) {
    assert.deepEqual((await search(text)).map((row) => row.id), ['7'], text);
  }
  for (const text of ['%', '_', '\\', "' OR 1=1 --"]) {
    assert.equal((await search(text)).length, 1, text);
    assert.notEqual((await search(text))[0].id, '7');
  }
  assert.equal((await search('없는 단어')).length, 0);
  assert.equal((await search('   ')).length, 2);
});

test('검색은 전체 DB를 대상으로 시각·ID 순서와 분할 조회를 유지', async () => {
  reset();
  const first = await records.createRecord({ memo: '찾기 OLD', photos: [], occurredAt: at });
  for (let i = 0; i < 55; i++) await records.createRecord({ memo: `다른 글 ${i}`, photos: [], occurredAt: '2026-01-01T00:00:00Z' });
  assert.equal((await records.searchRecords({ text: 'old', favoritesOnly: false, limit: 50 }))[0].id, first);
  const firstPage = await records.searchRecords({ text: '', favoritesOnly: false, limit: 50 });
  const nextPage = await records.searchRecords({ text: '', favoritesOnly: false, limit: 100 });
  assert.equal(firstPage.length, 50);
  assert.equal(nextPage.length, 56);
  assert.deepEqual(nextPage.slice(0, 50), firstPage);
  assert.equal(nextPage.at(-1).id, first);
});

test('달·날짜별 조회는 현지 시각 기준이고 아끼는 순간만 볼 수 있음', async () => {
  reset();
  const local = (year, month, day, hour = 12) => new Date(year, month, day, hour).toISOString();
  // 달의 첫날 0시와 마지막 날 23시는 UTC로는 이웃 달에 걸칠 수 있다.
  const first = await records.createRecord({ memo: '사월 첫날', photos: [], occurredAt: local(2025, 3, 1, 0) });
  const last = await records.createRecord({ memo: '사월 끝날', photos: [], occurredAt: local(2025, 3, 30, 23) });
  await records.createRecord({ memo: '삼월', photos: [], occurredAt: local(2025, 2, 31, 23) });
  await records.createRecord({ memo: '오월', photos: [], occurredAt: local(2025, 4, 1, 0) });
  await records.setRecordFavorite(first, true);
  const months = browse.countMonths(await records.listRecordDates(false));
  assert.deepEqual(months, [{ year: 2025, month: 4, count: 1 }, { year: 2025, month: 3, count: 2 }, { year: 2025, month: 2, count: 1 }]);
  assert.deepEqual(browse.countMonths(await records.listRecordDates(true)), [{ year: 2025, month: 3, count: 1 }]);
  const range = browse.monthRange({ year: 2025, month: 3 });
  const april = await records.listRecordsBetween(range.from, range.to, false);
  assert.deepEqual(april.map((record) => record.id), [last, first]);
  assert.deepEqual((await records.listRecordsBetween(range.from, range.to, true)).map((record) => record.id), [first]);
  const calendar = browse.buildCalendar({ year: 2025, month: 3 }, april);
  assert.equal(calendar.length, 5);
  assert.deepEqual(calendar[0].map((cell) => cell?.day ?? null), [null, null, 1, 2, 3, 4, 5]);
  assert.equal(calendar[0][2].count, 1);
  assert.equal(calendar[4][3].day, 30);
  assert.equal(calendar[4][3].count, 1);
  assert.equal(calendar[4][4], null);
  assert.equal(calendar.flat().filter((cell) => cell?.count).length, 2);
});

test('장소는 이름이나 동 단위로 묶고 많은 곳부터, 묶음의 기록은 최신순', async () => {
  for (const [place, label] of [
    [{ name: ' 안목해변 ', address: '강원 강릉시 창해로14번길 20', source: 'manual' }, '안목해변'],
    [{ address: '대한민국 서울특별시 마포구 연남동 123-45', source: 'estimated' }, '서울특별시 마포구 연남동'],
    [{ address: '경기도 성남시 분당구 정자동 1', source: 'manual' }, '경기도 성남시 분당구 정자동'],
    [{ address: '서울 마포구 동교로 123 101동 202호', source: 'manual' }, '서울 마포구 동교로'],
    [{ address: '제주특별자치도 서귀포시 성산읍 일출로 284-12', source: 'manual' }, '제주특별자치도 서귀포시 성산읍'],
    [{ address: '1600 Amphitheatre Parkway Mountain View', source: 'manual' }, '1600 Amphitheatre Parkway'],
    [{ address: '부산', source: 'manual' }, '부산'],
    [undefined, undefined],
  ]) assert.equal(browse.placeGroupLabel(place), label);

  reset();
  const add = (memo, place, occurredAt) => records.createRecord({ memo, photos: [], occurredAt, place });
  const old = await add('연남 하나', { address: '서울 마포구 연남동 1', source: 'manual' }, '2025-01-01T00:00:00Z');
  const recent = await add('연남 둘', { address: '서울 마포구 연남동 99-1', source: 'manual' }, '2026-01-01T00:00:00Z');
  const beach = await add('바다', { name: '안목해변', source: 'manual' }, '2026-06-01T00:00:00Z');
  await add('바다 둘', { name: '안목 해변', source: 'manual' }, '2024-06-01T00:00:00Z');
  await add('성산', { address: '제주 서귀포시 성산읍 1', source: 'manual' }, '2026-07-01T00:00:00Z');
  await add('장소 없음', undefined, '2026-08-01T00:00:00Z');
  await records.setRecordFavorite(old, true);
  const { rows, total } = await records.listPlaceRows(false);
  assert.equal(total, 6); assert.equal(rows.length, 5);
  const groups = browse.groupPlaces(rows);
  assert.deepEqual(groups.map((group) => [group.label, group.count]), [['안목해변', 2], ['서울 마포구 연남동', 2], ['제주 서귀포시 성산읍', 1]]);
  assert.equal(groups[0].ids[0], beach);
  assert.deepEqual(groups[1].ids, [recent, old]);
  assert.deepEqual((await records.listRecordsByIds([old, recent, 'x', '0'])).map((record) => record.id), [recent, old]);
  assert.deepEqual(await records.listRecordsByIds([]), []);
  const favorites = await records.listPlaceRows(true);
  assert.equal(favorites.total, 1);
  assert.deepEqual(browse.groupPlaces(favorites.rows).map((group) => group.ids), [[old]]);
});

test('사진 보기는 사진이 있는 기록만 최신순으로, 아끼는 순간만도 가능', async () => {
  await seed();
  const plain = await records.createRecord({ memo: '글만', photos: [], occurredAt: '2020-01-01T00:00:00Z' });
  assert.deepEqual((await records.listPhotoRecords(false, 50)).map((record) => record.id), ['7']);
  assert.equal((await records.listPhotoRecords(true, 50)).length, 0);
  await records.setRecordFavorite('7', true);
  await records.setRecordFavorite(plain, true);
  assert.deepEqual((await records.listPhotoRecords(true, 50)).map((record) => record.id), ['7']);
});

test('즐겨찾기 저장·해제와 기존 기록 수정은 내용·사진·장소·기록 시각 보존', async () => {
  await seed();
  const original = await records.getRecord('7');
  assert.equal(original.isFavorite, false);
  await records.setRecordFavorite('7', true);
  let result = await records.getRecord('7');
  for (const key of ['memo', 'photos', 'place', 'occurredAt', 'createdAt']) assert.deepEqual(result[key], original[key]);
  assert.equal(result.isFavorite, true);
  await records.updateRecord('7', { memo: '수정한 한마디', photos: result.photos });
  assert.equal((await records.getRecord('7')).isFavorite, true);
  assert.equal((await records.searchRecords({ text: '산책길', favoritesOnly: true, limit: 50 })).length, 1);
  assert.equal((await records.searchRecords({ text: '불일치', favoritesOnly: true, limit: 50 })).length, 0);
  await records.setRecordFavorite('7', false);
  assert.equal((await records.searchRecords({ text: '', favoritesOnly: true, limit: 50 })).length, 0);
});

test('즐겨찾기 쓰기 실패·없는 기록은 기존 데이터 유지', async () => {
  await seed();
  const before = await records.getRecord('7');
  failFavoriteWrite = true;
  await assert.rejects(records.setRecordFavorite('7', true));
  failFavoriteWrite = false;
  assert.deepEqual(await records.getRecord('7'), before);
  await assert.rejects(records.setRecordFavorite('999', true), records.RecordNotFoundError);
  await assert.rejects(records.setRecordFavorite('bad', true), records.RecordNotFoundError);
});

test('v2 백업은 즐겨찾기를 왕복하고 v1 백업은 해제 상태로 복원', async () => {
  await seed(); await records.setRecordFavorite('7', true);
  const file = await backup.createBackup(noop);
  const manifest = JSON.parse(Buffer.from(unzipSync(fs.readFileSync(file.path))['manifest.json']).toString());
  assert.equal(manifest.version, 2);
  assert.equal(manifest.records[0].isFavorite, true);
  select(file);
  await backup.restoreBackup(await backup.prepareBackup(noop), noop);
  assert.equal((await records.getRecord('7')).isFavorite, true);
  const legacy = changedZip(file, (entries) => {
    const data = JSON.parse(Buffer.from(entries['manifest.json']).toString());
    data.version = 1; delete data.records[0].isFavorite;
    entries['manifest.json'] = Buffer.from(JSON.stringify(data));
  });
  select(legacy);
  await backup.restoreBackup(await backup.prepareBackup(noop), noop);
  assert.equal((await records.getRecord('7')).isFavorite, false);
  manifest.records[0].isFavorite = 'true';
  assert.throws(() => validateManifest(manifest));
});

test('DB v4→v5는 기록·사진·설정·ID 순번을 보존하고 신규 DB도 초기화', async () => {
  for (const legacy of [true, false]) {
    const db = new DatabaseSync(':memory:');
    if (legacy) db.exec(`CREATE TABLE records (id INTEGER PRIMARY KEY AUTOINCREMENT, memo TEXT, occurred_at TEXT, created_at TEXT, updated_at TEXT, photos_json TEXT, place_json TEXT);
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
      INSERT INTO records VALUES (7, '기존 글', '${at}', '${at}', '${at}', '[]', NULL);
      INSERT INTO settings VALUES ('appearance-mode', 'dark');
      UPDATE sqlite_sequence SET seq = 80 WHERE name = 'records'; PRAGMA user_version = 4;`);
    const wrapper = {
      execAsync: async (sql) => db.exec(sql),
      getFirstAsync: async (sql) => db.prepare(sql).get(),
      withTransactionAsync: async (fn) => { db.exec('BEGIN'); try { await fn(); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; } },
      closeAsync: async () => db.close(),
    };
    const filename = path.join(sourceRoot, 'lib/database.ts');
    const migration = new Module(filename);
    migration.require = (name) => name === 'expo-sqlite' ? { openDatabaseAsync: async () => wrapper } : require(name);
    migration._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
    await migration.exports.getDatabase();
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 5);
    if (legacy) {
      assert.equal(db.prepare('SELECT is_favorite FROM records').get().is_favorite, 0);
      assert.equal(db.prepare('SELECT memo FROM records').get().memo, '기존 글');
      assert.equal(db.prepare('SELECT value FROM settings').get().value, 'dark');
      assert.equal(db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'records'").get().seq, 80);
    }
    if (!legacy) db.exec("INSERT INTO records (memo, occurred_at, created_at, updated_at) VALUES ('new', 'now', 'now', 'now')");
    assert.throws(() => db.exec('UPDATE records SET is_favorite = 2'));
    db.close();
  }
});


test('사진 속 ZIP 시그니처와 조각 경계의 시그니처를 데이터로 보존', async () => {
  await seed();
  const bytes = Buffer.alloc(600_000, 0x42);
  // 기존 스트림 파서가 무압축 파일의 끝으로 오인하던 데이터 디스크립터.
  for (const offset of [262_142, 300_000, 524_286]) {
    Buffer.from([0x50, 0x4b, 0x07, 0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).copy(bytes, offset);
  }
  Buffer.from([0x50, 0x4b, 0x03, 0x04]).copy(bytes, 400_000);
  fs.writeFileSync(path.join(Paths.document.path, 'photos', 'original.png'), bytes);
  const archive = await backup.createBackup(noop);
  select(archive);
  const prepared = await backup.prepareBackup(noop);
  assert.deepEqual(fs.readFileSync(new File(prepared.directory, 'original.png').path), bytes);
  await backup.restoreBackup(prepared, noop);
  const record = await records.getRecord('7');
  assert.deepEqual(fs.readFileSync(new File(Paths.document, 'photos', record.photos[0].relativePath).path), bytes);
});

test('중앙 디렉터리의 크기·오프셋·CRC·로컬 헤더 불일치 거부', async () => {
  const archive = await seed();
  const original = fs.readFileSync(archive.path);
  const central = original.readUInt32LE(original.length - 6);
  for (const mutate of [
    (bytes) => bytes.writeUInt32LE(bytes.readUInt32LE(central + 24) - 1, central + 24),
    (bytes) => bytes.writeUInt32LE(1, central + 42),
    (bytes) => bytes.writeUInt32LE(0, central + 16),
    (bytes) => bytes.writeUInt16LE(8, 8),
    (bytes) => { bytes[30] ^= 1; },
    (bytes) => { bytes[50] ^= 1; },
  ]) {
    const bytes = Buffer.from(original);
    mutate(bytes);
    const broken = new File(Paths.cache, 'broken-central.zip');
    fs.writeFileSync(broken.path, bytes);
    select(broken);
    await assert.rejects(backup.prepareBackup(noop));
    assert.equal((await records.getRecord('7')).photos[0].relativePath, 'original.png');
    assert.deepEqual(fs.readFileSync(path.join(Paths.document.path, 'photos', 'original.png')), image);
  }
});

test('DB 커밋 후 연결 종료 오류에도 DB가 참조하는 복원 사진 보존', async () => {
  const archive = await seed();
  select(archive);
  const prepared = await backup.prepareBackup(noop);
  failAfterCommit = true;
  await assert.rejects(backup.restoreBackup(prepared, noop), /connection close failure/);
  failAfterCommit = false;
  const record = await records.getRecord('7');
  assert.notEqual(record.photos[0].relativePath, 'original.png');
  assert.deepEqual(fs.readFileSync(new File(Paths.document, 'photos', record.photos[0].relativePath).path), image);
});

after(() => { sqlite.close(); fs.rmSync(root, { recursive: true, force: true }); });

test('새 미래 기록과 미래 시각으로의 변경을 막고 이전 버전의 기록 시각은 보존', async () => {
  reset();
  const future = new Date(Date.now() + 60_000).toISOString();
  const later = new Date(Date.now() + 120_000).toISOString();
  const rejectsFuture = { name: 'FutureRecordDateError' };

  await assert.rejects(records.createRecord({ memo: '미래 기록', photos: [], occurredAt: future }), rejectsFuture);
  const id = await records.createRecord({ memo: '오늘의 기록', photos: [], occurredAt: at });
  await assert.rejects(records.updateRecord(id, { memo: '수정', photos: [], occurredAt: future }), rejectsFuture);
  assert.equal((await records.getRecord(id)).memo, '오늘의 기록');

  sqlite.prepare('UPDATE records SET occurred_at = ? WHERE id = ?').run(future, id);
  await assert.rejects(records.updateRecord(id, { memo: '수정', photos: [], occurredAt: later }), rejectsFuture);
  await records.updateRecord(id, { memo: '날짜를 유지한 수정', photos: [], occurredAt: future });
  assert.equal((await records.getRecord(id)).occurredAt, future);
  await records.updateRecord(id, { memo: '날짜 수정', photos: [], occurredAt: at });
  assert.equal((await records.getRecord(id)).occurredAt, at);
});

test('오늘로 옮길 때 아직 지나지 않은 시각만 현재 시각으로 맞춘다', () => {
  const { selectRecordDay } = load('@/features/records/format');
  const now = new Date(2026, 10, 19, 10, 30, 12, 345);
  const late = new Date(2026, 10, 18, 23, 15, 8, 123);
  const early = new Date(2026, 10, 18, 9, 15, 8, 123);

  assert.deepEqual(selectRecordDay(late, now, now), { date: now, adjusted: true });
  assert.deepEqual(selectRecordDay(early, now, now), {
    date: new Date(2026, 10, 19, 9, 15, 8, 123), adjusted: false,
  });
  assert.deepEqual(selectRecordDay(late, new Date(2026, 10, 17), now), {
    date: new Date(2026, 10, 17, 23, 15, 8, 123), adjusted: false,
  });
});

test('마지막 백업 상태: 백업 전에는 전체 기록, 백업 뒤에는 새 기록만 센다', async () => {
  reset();
  const status = load('@/features/backup/status');
  sqlite.prepare("DELETE FROM settings WHERE key LIKE 'last-backup-%'").run();
  await records.createRecord({ memo: '첫 기록', photos: [], occurredAt: at });
  assert.deepEqual(await status.loadBackupStatus(), { lastAt: null, kind: null, newRecords: 1 });
  assert.equal(status.backupStatusLabel({ lastAt: null }), '아직 백업한 적 없어요');

  await new Promise((resolve) => setTimeout(resolve, 5));
  await status.markBackedUp('drive');
  await new Promise((resolve) => setTimeout(resolve, 5));
  const saved = await status.loadBackupStatus();
  assert.equal(saved.kind, 'drive');
  assert.equal(saved.newRecords, 0);
  await records.createRecord({ memo: '백업 뒤 기록', photos: [], occurredAt: at });
  assert.equal((await status.loadBackupStatus()).newRecords, 1);

  const now = new Date(2026, 10, 19, 9, 0);
  assert.equal(status.backupStatusLabel({ lastAt: new Date(2026, 10, 19, 0, 5).toISOString() }, now), '오늘 백업했어요');
  assert.equal(status.backupStatusLabel({ lastAt: new Date(2026, 10, 18, 23, 50).toISOString() }, now), '마지막 백업 어제');
  assert.equal(status.backupStatusLabel({ lastAt: new Date(2026, 10, 7, 12, 0).toISOString() }, now), '마지막 백업 12일 전');
});
