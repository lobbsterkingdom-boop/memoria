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
  }).outputText, { exports, Date, Intl, Math, require: key => {
    if (!(key in imports)) throw new Error(key);
    return imports[key];
  } });
  return exports;
}
const profile = load('../context/profile.ts');
const picker = load('../context/todo-picker.ts', { './profile': profile });
test('date picker accepts existing German and ISO dates without inventing absent/invalid dates', () => {
  assert.equal(picker.pickerDate('7.11.2026'), '2026-11-07');
  assert.equal(picker.pickerDate('07112026'), '2026-11-07');
  assert.equal(picker.pickerDate('2028-02-29'), '2028-02-29');
  assert.equal(picker.pickerDate('31.02.2026'), null);
  assert.equal(picker.pickerDate(''), null);
});
test('clock preserves exact minutes and full 24-hour range', () => {
  assert.equal(picker.formatPickerTime(0, 0), '00:00');
  assert.equal(picker.formatPickerTime(23, 59), '23:59');
  assert.equal(picker.formatPickerTime(8, 7), '08:07');
  assert.throws(() => picker.formatPickerTime(24, 0));
  assert.throws(() => picker.formatPickerTime(12, 60));
});
test('clock touch coordinates select every 24h hour and every exact minute at different sizes', () => {
  for (const size of [190, 240, 280]) {
    for (let hour = 0; hour < 24; hour++) {
      const angle = (hour % 12) * Math.PI / 6;
      const radius = size * ((hour === 0 || hour > 12) ? 0.25 : 0.42);
      assert.equal(picker.clockValueAt(size / 2 + Math.sin(angle) * radius,
        size / 2 - Math.cos(angle) * radius, size, 'hour'), hour);
    }
    for (let minute = 0; minute < 60; minute++) {
      const angle = minute * Math.PI / 30;
      assert.equal(picker.clockValueAt(size / 2 + Math.sin(angle) * size * 0.42,
        size / 2 - Math.cos(angle) * size * 0.42, size, 'minute'), minute);
    }
  }
  assert.throws(() => picker.clockValueAt(0, 0, 0, 'hour'));
});
test('dragging uses the face page offset, not a touched child or screen origin', () => {
  for (const frame of [{ x: 25, y: 520, size: 240 }, { x: 40, y: -130, size: 210 }]) {
    const c = frame.size / 2;
    const point = (angle, radius) => [
      frame.x + c + Math.sin(angle) * frame.size * radius,
      frame.y + c - Math.cos(angle) * frame.size * radius,
    ];
    for (let h = 0; h < 24; h++) {
      const p = point((h % 12) * Math.PI / 6, h === 0 || h > 12 ? 0.24 : 0.4);
      assert.equal(picker.draggedClockValue(...p, frame, 'hour'), h);
    }
    for (let m = 0; m < 60; m++) {
      assert.equal(picker.draggedClockValue(...point(m * Math.PI / 30, 0.4), frame, 'minute'), m);
    }
    assert.equal(picker.draggedClockValue(frame.x + c, frame.y + c, frame, 'hour'), null);
  }
});
