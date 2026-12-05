const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(
  path.join(__dirname, '../lib/api/memory-topics.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsObject });
const { canonicalMemoryTopic, memoryClassificationFormat, memoryClassificationPrompt } = exportsObject;

test('new memory themes are not forced into existing people or categories', () => {
  assert.equal(canonicalMemoryTopic('Reisen', ['Marcel', 'Arbeit']), 'Reisen');
  assert.equal(canonicalMemoryTopic('Jana', ['Marcel']), 'Jana');
  assert.equal(canonicalMemoryTopic('Fotografie', ['Reisen']), 'Fotografie');
  assert.equal(canonicalMemoryTopic('Garten', []), 'Garten');
});

test('same person is reused without fuzzy name merging', () => {
  assert.equal(canonicalMemoryTopic(' marcel ', ['Marcel']), 'Marcel');
  assert.equal(canonicalMemoryTopic('Marcella', ['Marcel']), 'Marcella');
  assert.throws(() => canonicalMemoryTopic('   ', ['Marcel']));
});

test('structured output leaves topic names open and only limits coarse categories', () => {
  const { schema, strict } = memoryClassificationFormat.json_schema;
  assert.equal(strict, true);
  assert.equal(schema.properties.topic.enum, undefined);
  assert.equal(schema.properties.topic.minLength, 1);
  assert.equal(schema.properties.topic.maxLength, 80);
  assert.equal(JSON.stringify(schema.properties.category.enum), JSON.stringify(['Menschen', 'Alltag', 'Arbeit', 'Wissen']));
  assert.match(memoryClassificationPrompt, /KEINE abgeschlossene Auswahlliste/);
  assert.match(memoryClassificationPrompt, /ERSTELLE/);
});
