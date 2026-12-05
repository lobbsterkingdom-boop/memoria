const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(
  path.join(__dirname, '../lib/api/todo-topics.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsObject });
const { thematicLists, canonicalTopic, todoExtractionFormat } = exportsObject;

test('catch-all lists do not bias new topic assignments', () => {
  assert.equal(JSON.stringify(thematicLists(['Sonstiges', 'Allgemein', ' Arbeit ', 'Familie', 'To-dos', 'Arbeit'])),
    JSON.stringify(['Arbeit', 'Familie']));
  assert.equal(thematicLists(['Sonstiges']).length, 0);
});
test('existing names are reused and new themes are not forced into an old list', () => {
  assert.equal(canonicalTopic(' arbeit ', ['Arbeit', 'Familie']), 'Arbeit');
  assert.equal(canonicalTopic('Gesundheit', ['Arbeit', 'Familie']), 'Gesundheit');
  const names = [];
  names.push(canonicalTopic('Reisen', names));
  assert.equal(canonicalTopic('reisen', names), 'Reisen');
});
test('structured extraction requires an individual topic without restricting new names', () => {
  const task = todoExtractionFormat.json_schema.schema.properties.tasks.items;
  assert.ok(task.required.includes('listName'));
  assert.equal(task.properties.listName.type, 'string');
  assert.equal(task.properties.listName.enum, undefined);
});
