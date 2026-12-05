const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, imports = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, {
    exports, Date, Intl, TextEncoder, Uint8Array, Uint32Array, DataView,
    require: key => { if (!(key in imports)) throw new Error(key); return imports[key]; },
  });
  return exports;
}
const profile = load(path.join(__dirname, '../context/profile.ts'));
const todo = load(path.join(__dirname, '../context/todos.ts'), { './profile': profile });
const hash = load(path.join(__dirname, '../lib/api/hash.ts'));
const deadline = load(path.join(__dirname, '../lib/api/todo-time.ts'));
const events = load(path.join(__dirname, '../lib/api/profile-events.ts'), {
  './todo-time': deadline, './hash': hash,
});
const proposal = (patch = {}) => ({ title: 'Testaufgabe', listName: 'Privat', dueDate: '2026-11-05', dueTime: null, deadlineText: '', ...patch });
const task = (patch = {}) => ({ ...proposal(), id: 'test', createdAt: '2026-11-04T10:00:00Z', completedAt: null, ...patch });

test('German relative dates resolve on local calendar across week/year boundaries', () => {
  assert.equal(deadline.relativeDeadline('bis Sonntag', '2026-11-05'), '2026-11-08');
  assert.equal(deadline.relativeDeadline('Ende kommender Woche', '2026-11-05'), '2026-11-15');
  assert.equal(deadline.relativeDeadline('Ende dieser Woche', '2026-11-08'), '2026-11-08');
  assert.equal(deadline.relativeDeadline('nächsten Sonntag', '2026-11-08'), '2026-11-15');
  assert.equal(deadline.relativeDeadline('nächste Woche Montag', '2026-11-08'), '2026-11-09');
  assert.equal(deadline.relativeDeadline('übermorgen', '2026-12-31'), '2027-01-02');
  assert.equal(deadline.relativeDeadline('morgen', '2026-12-31'), '2027-01-01');
  assert.equal(deadline.relativeDeadline('heute', '2026-11-05'), '2026-11-05');
  assert.equal(deadline.relativeDeadline('irgendwann', '2026-11-05'), null);
});
test('timezone context verifies local day rather than assuming server UTC date', () => {
  const time = { now: '2026-11-05T22:30:00Z', localDate: '2026-11-06', timeZone: 'Europe/Athens' };
  assert.equal(deadline.checkedTime(time).localDate, '2026-11-06');
  assert.throws(() => deadline.checkedTime({ ...time, localDate: '2026-11-05' }));
  assert.throws(() => deadline.checkedTime({ ...time, timeZone: 'invalid/zone' }));
  assert.equal(deadline.validDay('2026-02-30'), false);
});
test('manual dates normalize, absent dates remain absent and impossible values fail', () => {
  assert.equal(todo.normalizeTodo(proposal({ dueDate: '05112026' })).dueDate, '2026-11-05');
  assert.equal(todo.normalizeTodo(proposal({ dueDate: '5.11.2026' })).dueDate, '2026-11-05');
  assert.equal(todo.normalizeTodo(proposal({ dueDate: null })).dueDate, null);
  assert.throws(() => todo.normalizeTodo(proposal({ dueDate: '31.02.2026' })));
  assert.throws(() => todo.normalizeTodo(proposal({ dueTime: '25:00' })));
  assert.throws(() => todo.normalizeTodo(proposal({ title: '  ' })));
  assert.throws(() => todo.normalizeTodo(proposal({ listName: '' })));
});
test('daily list carries overdue/undated tasks and includes only completions from today', () => {
  const completedAt = new Date(2026, 10, 5, 20).toISOString();
  const previous = new Date(2026, 10, 4, 20).toISOString();
  const list = todo.todayTasks([
    task({ id: 'overdue', dueDate: '2026-11-04' }), task({ id: 'today' }),
    task({ id: 'future', dueDate: '2026-11-06' }), task({ id: 'undated', dueDate: null }),
    task({ id: 'done-today', completedAt }), task({ id: 'done-before', completedAt: previous }),
  ], '2026-11-05').map(t => t.id);
  assert.deepEqual([...list], ['overdue', 'today', 'undated', 'done-today']);
  assert.ok(!todo.todayTasks([task({ completedAt })], '2026-11-06').length);
});
test('stored tasks reject corruption and preserve completion and list metadata', () => {
  const result = todo.readTasks(JSON.stringify([task()]));
  assert.equal(result[0].listName, 'Privat');
  assert.equal(result[0].completedAt, null);
  assert.throws(() => todo.readTasks('[{}]'));
  assert.throws(() => todo.readTasks(JSON.stringify([task(), task()])));
  assert.equal(todo.readTasks(null).length, 0);
});
test('morning notification plan respects local 08:00, future deadlines, completion and bounded horizon', () => {
  const now = new Date(2026, 10, 5, 7);
  const plan = todo.morningPlan([task()], [], now);
  assert.equal(plan.length, 14);
  assert.equal(plan[0].date.getHours(), 8);
  assert.equal(todo.localDate(plan[0].date), '2026-11-05');
  assert.match(plan[0].body, /1 offene Aufgabe/);
  assert.equal(todo.morningPlan([task({ completedAt: now.toISOString() })], [], now).length, 0);
  const future = todo.morningPlan([task({ dueDate: '2026-11-08' })], [], now);
  assert.equal(todo.localDate(future[0].date), '2026-11-08');
  assert.equal(todo.localDate(todo.morningPlan([task()], [], new Date(2026, 10, 5, 9))[0].date), '2026-11-06');
  assert.equal(todo.morningPlan([], [{ eventDate: '2026-11-06' }], now).length, 2);
});

test('explicit profile birthdays and anniversaries produce sourced upcoming events without AI', () => {
  const p = { birthday: '07.11.1992', weddingAnniversary: '08.11.2018',
    customFields: [{ id: 'friend', label: 'Geburtstag von Testperson', value: '06.11.1990' }] };
  const hints = events.profileEvents(p, '2026-11-06');
  assert.equal(hints.length, 3);
  assert.match(hints[0].title, /morgen/);
  assert.equal(hints[0].eventDate, '2026-11-07');
  assert.equal(hints[0].evidence, p.birthday);
  assert.equal(hints[0].usedProfile, true);
  assert.equal(hints[2].eventDate, '2026-11-06');
  assert.match(hints[2].title, /heute/);
});
test('calendar events handle year rollover and never turn one-off events into anniversaries', () => {
  const p = { birthday: '', weddingAnniversary: '', customFields: [
    { id: 'annual', label: 'Geburtstag', value: '02.01.1990' },
    { id: 'once', label: 'Taufe', value: '02.01.2025' },
    { id: 'bad', label: 'Geburtstag', value: '31.02.1990' },
    { id: 'future', label: 'Geburtstag', value: '02.01.2090' },
  ] };
  const hints = events.profileEvents(p, '2026-12-30');
  assert.equal(hints.length, 1);
  assert.equal(hints[0].eventDate, '2027-01-02');
  assert.equal(events.profileEvents(undefined, '2026-11-06').length, 0);
});
test('the same birthday is not repeated as an AI hint with a different evidence representation', () => {
  const profile = { birthday: '', weddingAnniversary: '', customFields: [
    { id: 'friend', label: 'Geburtstag von Testperson', value: '07.11.1992' },
  ] };
  const event = events.profileEvents(profile, '2026-11-06')[0];
  for (const evidence of ['07.11.1992', 'Geburtstag von Testperson', 'Geburtstag von Testperson: 07.11.1992']) {
    assert.equal(events.sameProfileEvent(event, { eventDate: '2026-11-07', evidence, usedProfile: true }, profile), true);
  }
  assert.equal(events.sameProfileEvent(event, { eventDate: '2026-11-08', evidence: event.evidence, usedProfile: true }, profile), false);
  assert.equal(events.sameProfileEvent(event, { eventDate: event.eventDate, evidence: event.evidence, usedProfile: false }, profile), false);
});
