const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(name, imports = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../context/', name + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, Date, Intl, require: key => {
    if (!(key in imports)) throw new Error(key);
    return imports[key];
  } });
  return exports;
}
const profile = load('profile');
const todos = load('todos', { './profile': profile });
const backup = load('backup', { zod: require('zod'), './profile': profile, './todos': todos });
const now = '2026-11-11T12:00:00.000Z';
const sample = () => ({
  notes: [{ id: 'note-a', title: 'Urlaub', category: 'Alltag', createdAt: now, updatedAt: now,
    entries: [{ id: 'entry-a', text: 'Schöner Urlaub am See', summary: 'Urlaub', createdAt: now }] }],
  todos: [{ id: 'todo-a', title: 'Koffer packen', listName: 'Reisen', dueDate: '2026-11-12', dueTime: '23:17',
    deadlineText: 'morgen', createdAt: now, completedAt: now }],
  chat: [{ id: 'chat-a', role: 'assistant', content: 'Urlaub am See', createdAt: now,
    sourceIds: ['note-a'], todoIds: ['todo-a'], usedProfile: true }],
  profile: { ...profile.emptyProfile(), name: 'Backup-Test', birthday: '01.01.2000',
    customFields: [{ id: 'field-a', label: 'Hobby', value: 'Lesen' }] },
  draft: 'Noch nicht gespeicherte Erinnerung',
});
const plain = value => JSON.parse(JSON.stringify(value));
const valid = value => backup.parseBackup(JSON.stringify(backup.makeBackup(value))).data;

test('portable JSON round trip preserves IDs, dates, exact times, completed tasks, sources, profile and draft', () => {
  assert.deepEqual(plain(valid(sample())), sample());
  assert.deepEqual(plain(backup.mergeBackup(backup.emptyData(), valid(sample()))), sample());
});
test('invalid or future files, duplicate IDs, broken dates and partial profiles reject the whole file', () => {
  const original = backup.makeBackup(sample());
  for (const mutate of [
    b => { b.version = 2; },
    b => { delete b.data.profile; },
    b => { b.data.notes[0].entries.push(b.data.notes[0].entries[0]); },
    b => { b.data.todos[0].dueDate = '2026-02-30'; },
    b => { b.data.todos[0].completedAt = 'bad'; },
    b => { b.data.todos[0].id = ''; },
    b => { b.data.todos[0].dueTime = '25:70'; },
    b => { b.data.chat[0].role = 'system'; },
    b => { b.data.profile.customFields[0].value = 42; },
    b => { b.data.audio = 'not supported'; },
  ]) {
    const changed = plain(original); mutate(changed);
    assert.throws(() => backup.parseBackup(JSON.stringify(changed)));
  }
  assert.throws(() => backup.parseBackup('not JSON'));
});
test('import is idempotent, preserves both record versions, remaps imported chat citations and never overwrites local profile', () => {
  const local = valid(sample()), incoming = valid(sample());
  incoming.notes[0].entries[0].text = 'Andere Urlaubserinnerung';
  incoming.todos[0].completedAt = null;
  incoming.profile.name = 'Anderer Name';
  incoming.profile.customFields[0].value = 'Musik';
  incoming.draft = 'Ein zweiter Entwurf';
  const merged = backup.mergeBackup(local, incoming);
  assert.equal(merged.notes.length, 2);
  assert.equal(merged.todos.length, 2);
  assert.equal(merged.chat.length, 2);
  assert.equal(merged.profile.name, 'Backup-Test');
  assert.ok(merged.profile.customFields.some(f => f.value === 'Anderer Name'));
  assert.ok(merged.profile.customFields.some(f => f.value === 'Musik'));
  assert.ok(merged.draft.includes(local.draft) && merged.draft.includes(incoming.draft));
  assert.equal(merged.chat[1].sourceIds[0], merged.notes[1].id);
  assert.equal(merged.chat[1].todoIds[0], merged.todos[1].id);
  assert.deepEqual(plain(backup.mergeBackup(merged, incoming)), plain(merged));
  assert.deepEqual(plain(local), sample());
});
test('oversized merged profiles fail before any storage writes rather than dropping fields', () => {
  const local = sample();
  local.profile.customFields = Array.from({ length: 30 }, (_, i) => ({ id: 'f' + i, label: 'Feld ' + i, value: 'Wert' }));
  assert.throws(() => backup.mergeBackup(local, sample()), /30/);
});
test('long conflicting profile labels remain idempotent after normalization', () => {
  const local = valid(sample()), incoming = valid(sample());
  incoming.profile.customFields[0].label = 'L'.repeat(80);
  incoming.profile.customFields[0].value = 'Different';
  const merged = backup.mergeBackup(local, incoming);
  assert.deepEqual(plain(backup.mergeBackup(merged, incoming)), plain(merged));
});

function fakeStorage() {
  const store = new Map(), failures = new Set();
  return {
    store, failures,
    getItem: async key => store.get(key) ?? null,
    setItem: async (key, value) => {
      if (failures.delete(key)) throw new Error('simulated write failure');
      store.set(key, value);
    },
    removeItem: async key => { store.delete(key); },
    multiGet: async keys => keys.map(key => [key, store.get(key) ?? null]),
  };
}
function storageModule(fake) {
  return load('local-storage', { '@react-native-async-storage/async-storage': { __esModule: true, default: fake },
    './profile': profile, './backup': backup });
}
test('restore/export share the provider write queue; stale callbacks cannot overwrite imported data', async () => {
  const fake = fakeStorage(), storage = storageModule(fake);
  const old = storage.createStorageSession();
  const write = old.setItem('memoria.draft.v1', 'Lokaler Entwurf');
  const restore = storage.restoreBackup(backup.makeBackup(sample()));
  await write; await restore;
  assert.equal(fake.store.has('memoria.restore-journal.v1'), false);
  await assert.rejects(old.setItem('memoria.notes.v1', '[]'), /wiederhergestellt/);
  const exported = await storage.exportBackup();
  assert.equal(exported.data.notes[0].entries[0].text, sample().notes[0].entries[0].text);
  assert.ok(exported.data.draft.startsWith('Lokaler Entwurf'));
  assert.equal(fake.store.has('memoria.consent.v1'), false);
  assert.equal(fake.store.has('memoria.todo-notifications.v1'), false);
});
test('failed partial writes roll back every previous value including originally missing keys', async () => {
  const fake = fakeStorage(), storage = storageModule(fake);
  fake.store.set('memoria.draft.v1', 'Original');
  fake.store.set('memoria.consent.v1', 'yes');
  fake.store.set('memoria.todo-notifications.v1', 'true');
  const before = [...fake.store];
  fake.failures.add('memoria.todos.v1');
  await assert.rejects(storage.restoreBackup(backup.makeBackup(sample())), /bisherigen Daten/);
  assert.deepEqual([...fake.store], before);
  assert.equal((await storage.exportBackup()).data.draft, 'Original');
});
test('startup rolls back a simulated interrupted import before exposing any data', async () => {
  const fake = fakeStorage(), storage = storageModule(fake);
  const keys = ['memoria.notes.v1', 'memoria.chat.v1', 'memoria.profile.v1', 'memoria.todos.v1', 'memoria.draft.v1'];
  fake.store.set('memoria.restore-journal.v1', JSON.stringify(keys.map(key => [key, key.includes('draft') ? 'Original' : null])));
  fake.store.set('memoria.notes.v1', JSON.stringify(sample().notes));
  assert.equal(await storage.createStorageSession().getItem('memoria.notes.v1'), null);
  assert.equal(fake.store.get('memoria.draft.v1'), 'Original');
  assert.equal(fake.store.has('memoria.restore-journal.v1'), false);
});
test('unreadable restore journals block further writes rather than risking original data', async () => {
  const fake = fakeStorage(), storage = storageModule(fake);
  fake.store.set('memoria.restore-journal.v1', '[["wrong-key","untrusted"]]');
  fake.store.set('memoria.draft.v1', 'Original');
  await assert.rejects(storage.createStorageSession().setItem('memoria.draft.v1', 'Overwrite'));
  assert.equal(fake.store.get('memoria.draft.v1'), 'Original');
});
