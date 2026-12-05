const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const exportsForTest = {};
const source = fs.readFileSync(path.join(__dirname, '../context/profile.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
vm.runInNewContext(compiled, { exports: exportsForTest });
const { emptyProfile, normalizeProfile, isProfileDate, normalizeProfileDate } = exportsForTest;
const plain = (value) => JSON.parse(JSON.stringify(value));

test('all fixed fields are optional and a new profile is empty', () => {
  const p = normalizeProfile(emptyProfile());
  assert.equal(p.name, '');
  assert.equal(p.birthday, '');
  assert.equal(p.weddingAnniversary, '');
  assert.equal(p.partnerName, '');
  assert.equal(p.motherName, '');
  assert.equal(p.fatherName, '');
  assert.equal(p.customFields.length, 0);
});

test('dates use the German format and must be real calendar dates', () => {
  for (const value of ['', '29.02.2024', '31.12.1990', '01.01.2000']) assert.equal(isProfileDate(value), true, value);
  for (const value of ['29.02.2025', '31.04.2020', '01.13.2020', '00.12.2020', '01.01.0000', '1990-12-31']) {
    assert.equal(isProfileDate(value), false, value);
  }
  assert.throws(() => normalizeProfile({ ...emptyProfile(), birthday: '31.02.2000' }), /Datum/);
});

test('forgotten punctuation and common date formats normalize before saving', () => {
  for (const value of ['14061991', '14.061991', '1406.1991', '14/06/1991', '14-06-1991', '1991-06-14', ' 14. 06. 1991 ']) {
    assert.equal(normalizeProfileDate(value), '14.06.1991', value);
    const p = normalizeProfile({ ...emptyProfile(), birthday: value, weddingAnniversary: value });
    assert.equal(p.birthday, '14.06.1991', value);
    assert.equal(p.weddingAnniversary, '14.06.1991', value);
  }
  assert.equal(normalizeProfileDate('1.2.2000'), '01.02.2000');
  assert.equal(normalizeProfileDate('1.22000'), '01.02.2000');
  assert.equal(normalizeProfileDate('14.61991'), '14.06.1991');
  assert.equal(normalizeProfileDate('   '), '');
});

test('invalid dates can be corrected or cleared and saved without losing other facts', () => {
  const draft = { ...emptyProfile(), name: 'Test', birthday: '31021991', weddingAnniversary: '07092018' };
  assert.throws(() => normalizeProfile(draft), /Geburtstag/);
  draft.birthday = '14061991';
  const saved = normalizeProfile(draft);
  assert.equal(saved.birthday, '14.06.1991');
  assert.equal(saved.weddingAnniversary, '07.09.2018');
  assert.equal(saved.name, 'Test');
  assert.equal(draft.birthday, '14061991', 'validation must not mutate the draft');
  assert.throws(() => normalizeProfile({ ...draft, weddingAnniversary: '31.04.2020' }), /Hochzeitstag/);
  assert.equal(normalizeProfile({ ...draft, weddingAnniversary: '' }).weddingAnniversary, '');
});

test('saved facts are trimmed, custom IDs preserved, empty draft rows omitted', () => {
  const p = normalizeProfile({
    ...emptyProfile(), name: '  Testname  ', partnerName: '  Beispiel  ',
    customFields: [{ id: 'pet', label: ' Haustier ', value: ' Testtier ' }, { id: 'blank', label: '', value: ' ' }],
  });
  assert.equal(p.name, 'Testname');
  assert.equal(p.partnerName, 'Beispiel');
  assert.deepEqual(plain(p.customFields), [{ id: 'pet', label: 'Haustier', value: 'Testtier' }]);
  assert.deepEqual(plain(normalizeProfile(JSON.parse(JSON.stringify(p)))), plain(p));
});

test('removing facts does not bring back older saved values', () => {
  const before = normalizeProfile({ ...emptyProfile(), motherName: 'Beispiel', customFields: [{ id: 'x', label: 'Test', value: 'Alt' }] });
  const after = normalizeProfile({ ...before, motherName: '', customFields: [] });
  assert.equal(after.motherName, '');
  assert.equal(after.customFields.length, 0);
});

test('partial custom fields, duplicate IDs and excessive input fail explicitly', () => {
  assert.throws(() => normalizeProfile({ ...emptyProfile(), customFields: [{ id: 'x', label: 'Test', value: '' }] }), /Bezeichnung/);
  assert.throws(() => normalizeProfile({ ...emptyProfile(), customFields: [{ id: 'x', label: '', value: 'Test' }] }), /Bezeichnung/);
  const row = { id: 'x', label: 'Test', value: 'Wert' };
  assert.throws(() => normalizeProfile({ ...emptyProfile(), customFields: [row, row] }), /eindeutige/);
  assert.throws(() => normalizeProfile({ ...emptyProfile(), name: 'a'.repeat(201) }), /Profilangaben/);
  assert.throws(() => normalizeProfile({ ...emptyProfile(), customFields: Array.from({ length: 31 }, (_, i) => ({ ...row, id: String(i) })) }), /30/);
  assert.throws(() => normalizeProfile(null), /Profilformat/);
});
