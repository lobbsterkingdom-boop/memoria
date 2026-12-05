const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function harness(role = 'assistant') {
  const frames = new Map();
  let frameId = 0;
  const effects = [];
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../hooks/useChatScrollAnchor.ts'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(compiled, {
    exports,
    require: (name) => {
      assert.equal(name, 'react');
      return {
        useRef: (current) => ({ current }),
        useCallback: (callback) => callback,
        useEffect: () => {},
        useLayoutEffect: (effect) => effects.push(effect),
      };
    },
    requestAnimationFrame: (callback) => {
      frames.set(++frameId, callback);
      return frameId;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
  });
  const calls = [];
  const hook = exports.useChatScrollAnchor({ id: 'latest', role });
  hook.list.current = { scrollToOffset: (options) => calls.push(options) };
  effects.forEach((effect) => effect());
  const flush = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback());
  };
  return { hook, calls, flush, ...exports };
}

test('long replies align their beginning inside the visible viewport', () => {
  const { replyStartOffset, CHAT_CONTENT_PADDING, CHAT_MESSAGE_MARGIN } = harness();
  for (const viewport of [250, 500, 800]) {
    for (const message of [900, 2000, 5000]) {
      const offset = replyStartOffset(message, viewport);
      const visualTop = viewport + offset - CHAT_CONTENT_PADDING - CHAT_MESSAGE_MARGIN - message;
      assert.ok(visualTop >= 0 && visualTop <= CHAT_CONTENT_PADDING * 2);
    }
  }
  assert.equal(replyStartOffset(80, 600), 0);
});

test('waits for the newest reply measurement, then anchors exactly once', () => {
  const { hook, calls, flush, replyStartOffset } = harness();
  hook.onViewportLayout(500);
  hook.onMessageLayout('older', 2000);
  flush();
  assert.equal(calls.length, 0);
  hook.onMessageLayout('latest', 1500);
  hook.onContentSizeChange();
  flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].offset, replyStartOffset(1500, 500));
  assert.equal(calls[0].animated, false);
  hook.onContentSizeChange();
  hook.onViewportLayout(600);
  flush();
  assert.equal(calls.length, 1, 'later layout changes must not interrupt reading');
});

test('manual scrolling cancels a pending automatic jump', () => {
  const { hook, calls, flush } = harness();
  hook.onViewportLayout(500);
  hook.onMessageLayout('latest', 1500);
  hook.onScrollBeginDrag();
  flush();
  hook.onContentSizeChange();
  flush();
  assert.equal(calls.length, 0);
});

test('outgoing questions retain normal inverted-list positioning', () => {
  const { hook, calls, flush } = harness('user');
  hook.onViewportLayout(500);
  flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].offset, 0);
});

test('up arrow reaches the oldest message, not the bottom of the inverted chat', () => {
  const { hook, calls, flush } = harness();
  hook.onViewportLayout(500);
  hook.onContentSizeChange(380, 2400);
  hook.scrollToBeginning(true);
  flush();
  assert.equal(calls.length, 1, 'explicit navigation cancels the pending reply anchor');
  assert.equal(calls[0].offset, 1900);
  assert.equal(calls[0].animated, true);
});

test('up arrow also handles conversations shorter than the viewport', () => {
  const { hook, calls } = harness();
  hook.onViewportLayout(500);
  hook.onContentSizeChange(380, 200);
  hook.scrollToBeginning(false);
  assert.equal(calls[0].offset, 0);
  assert.equal(calls[0].animated, false);
});
