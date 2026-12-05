const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(relative, imports = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, relative), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, Date, Intl, require: key => {
    if (!(key in imports)) throw new Error(key);
    return imports[key];
  } });
  return exports;
}
const profile = load('../context/profile.ts');
const todos = load('../context/todos.ts', { './profile': profile });
const calendar = load('../context/todo-calendar.ts', { './todos': todos });

test('calendar starts on Monday and covers a month with six complete weeks', () => {
  const days = [...calendar.calendarDays('2026-11')];
  assert.equal(days.length, 42);
  assert.equal(days[0], '2026-10-26');
  assert.equal(days[41], '2026-12-06');
  assert.equal(days.filter(day => day.startsWith('2026-11')).length, 30);
  assert.equal(new Set(days).size, 42);
});
test('Monday month start, leap day, DST months and year boundaries remain local calendar dates', () => {
  assert.equal(calendar.calendarDays('2027-02')[0], '2027-02-01');
  assert.equal(calendar.calendarDays('2028-02').includes('2028-02-29'), true);
  assert.equal(calendar.calendarDays('2027-02').includes('2027-02-29'), false);
  for (const month of ['2026-03', '2026-10']) {
    const days = calendar.calendarDays(month);
    assert.equal(new Set(days).size, 42);
    assert.equal(days.filter(day => day.startsWith(month)).length, 31);
  }
  assert.equal(calendar.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(calendar.shiftMonth('2027-01', -1), '2026-12');
  assert.throws(() => calendar.calendarDays('2026-13'));
});
test('tasks follow their exact deadline with completion retained and undated tasks excluded', () => {
  const tasks = [
    { id: 'later', title: 'Später', dueDate: '2026-11-07', dueTime: '14:00', completedAt: null },
    { id: 'done', title: 'Erledigt', dueDate: '2026-11-07', dueTime: '08:00', completedAt: '2026-11-08T10:00:00Z' },
    { id: 'early', title: 'Früh', dueDate: '2026-11-07', dueTime: '09:00', completedAt: null },
    { id: 'undated', title: 'Ohne Datum', dueDate: null, dueTime: null, completedAt: null },
    { id: 'other', title: 'Anderer Tag', dueDate: '2026-11-08', dueTime: null, completedAt: null },
  ];
  const original = JSON.stringify(tasks);
  assert.deepEqual([...calendar.tasksOnDay(tasks, '2026-11-07')].map(t => t.id), ['early', 'later', 'done']);
  assert.equal(calendar.tasksOnDay(tasks, '2026-11-09').length, 0);
  assert.equal(JSON.stringify(tasks), original);
  tasks[0].dueDate = '2026-11-09';
  assert.equal(calendar.tasksOnDay(tasks, '2026-11-09')[0].id, 'later');
});
