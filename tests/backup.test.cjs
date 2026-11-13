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
let failCopy = false;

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
  place_json TEXT CHECK(place_json IS NULL OR json_valid(place_json)),
  CHECK(length(trim(memo)) > 0 OR json_array_length(photos_json) > 0)
); CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);`);
const database = {
  getAllAsync: async (sql, ...args) => sqlite.prepare(sql).all(...args),
  getFirstAsync: async (sql, ...args) => sqlite.prepare(sql).get(...args) ?? null,
  runAsync: async (sql, ...args) => {
    if (failInsert && sql.startsWith('INSERT INTO records')) throw new Error('injected DB failure');
    const result = sqlite.prepare(sql).run(...args);
    return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
  },
  withExclusiveTransactionAsync: async (operation) => {
    sqlite.exec('BEGIN');
    try { await operation(database); sqlite.exec('COMMIT'); }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  },
};
const modules = new Map();
function load(name) {
  if (name === 'expo-file-system') return { File, Directory, Paths, FileMode: { ReadOnly: 'read', WriteOnly: 'write' } };
  if (name === 'expo-document-picker') return { getDocumentAsync: async () => selection ?? { canceled: true } };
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
const noop = () => {};
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=', 'base64');
const at = '2020-01-02T04:14:00.000Z';

function reset() {
  sqlite.exec("DELETE FROM records; DELETE FROM sqlite_sequence; DELETE FROM settings; INSERT INTO settings VALUES ('typography-preset', 'pretendard')");
  for (const dir of [Paths.cache, Paths.document]) { fs.rmSync(dir.path, { recursive: true, force: true }); dir.create(); }
  selection = undefined; freeSpace = 10_000_000_000; failInsert = false; failCopy = false;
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

after(() => { sqlite.close(); fs.rmSync(root, { recursive: true, force: true }); });
