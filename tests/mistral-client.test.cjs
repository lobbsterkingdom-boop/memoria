const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadTs(relPath, extraRequire = {}) {
  const filePath = path.join(__dirname, '..', relPath);
  const code = ts.transpileModule(fs.readFileSync(filePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: (id) => (id in extraRequire ? extraRequire[id] : require(id)),
    TextEncoder,
    Uint8Array,
    Uint32Array,
    DataView,
    Date,
    Intl,
    Math,
    Number,
    String,
    RegExp,
    Array,
    Boolean,
    Error,
    Headers,
    Response,
    FormData,
    Blob,
    AbortController,
    setTimeout,
    clearTimeout,
    JSON,
    Set,
    atob,
  };
  vm.runInNewContext(code, sandbox);
  return mod.exports;
}

const hashMod = loadTs('lib/api/hash.ts');
const todoTimeMod = loadTs('lib/api/todo-time.ts');
const profileEventsMod = loadTs('lib/api/profile-events.ts', {
  './hash': hashMod,
  './todo-time': todoTimeMod,
});

test('pure-JS sha256Hex matches Node crypto SHA-256 bit-for-bit', () => {
  for (const input of ['', 'hello', 'profile:birthday:2026-12-05', 'Ärger mit großen Umlauten & 1234567890!'.repeat(5)]) {
    const expected = crypto.createHash('sha256').update(input).digest('hex');
    assert.equal(hashMod.sha256Hex(input), expected);
  }
});

test('profileEvents generates deterministic upcoming annual reminders', () => {
  const events = profileEventsMod.profileEvents(
    {
      birthday: '07.12.1990',
      weddingAnniversary: '20.06.2020',
      customFields: [{ id: 'c1', label: 'Mamas Geburtstag', value: '05.12.1960' }],
    },
    '2026-12-05',
  );
  assert.equal(events.length, 2);
  assert.equal(events[0].eventDate, '2026-12-07');
  assert.equal(events[1].eventDate, '2026-12-05');
  assert.equal(events[1].id, crypto.createHash('sha256').update('profile:c1:2026-12-05').digest('hex').slice(0, 20));
});
