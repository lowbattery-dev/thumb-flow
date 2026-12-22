// Pure-logic tests (no Electron, no network): node --test test/
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbflow-unit-'));
const hook = Object.assign(new EventEmitter(), { starts: 0, start() { this.starts++; }, stop() {} });
const Key = { Ctrl: 29, CtrlRight: 3613, Meta: 3675, MetaRight: 3676 };
const net = { fetch: null };
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name === 'electron') return { app: { getPath: () => dir }, net };
  if (name === 'uiohook-napi') return { uIOhook: hook, UiohookKey: Key };
  return load.call(this, name, ...rest);
};
const store = require('../src/main/store');
const hotkey = require('../src/main/hotkey');
const cleanup = require('../src/main/cleanup');

const reply = (status, body, headers = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const said = (text) => reply(200, { choices: [{ finish_reason: 'stop', message: { content: text } }] });

test('hotkey', async (t) => {
  let log = [];
  hotkey.start({ onPress: () => log.push('press'), onRelease: () => log.push('release') });
  const down = (k) => hook.emit('keydown', { keycode: k });
  const up = (k) => hook.emit('keyup', { keycode: k });
  let now = 1e6;
  t.mock.method(Date, 'now', () => now);
  const fresh = () => { hotkey.reset(); log = []; now += 1e5; };

  await t.test('press and release, either order, 1000 times', () => {
    for (let i = 0; i < 1000; i++) {
      fresh();
      const [a, b] = i % 2 ? [Key.Ctrl, Key.Meta] : [Key.MetaRight, Key.CtrlRight];
      down(a); now += 100; down(b); down(b); now += 500; up(i % 3 ? a : b);
      assert.deepEqual(log, ['press', 'release']);
    }
  });
  await t.test('Win key-up lost to the lock screen does not arm Ctrl', () => {
    fresh();
    down(Key.Meta); now += 60000; down(Key.Ctrl);
    assert.deepEqual(log, []);
    up(Key.Ctrl); down(Key.Ctrl); down(Key.Meta);
    assert.deepEqual(log, ['press']);
  });
  await t.test('missed key-up is recovered from the physical state', () => {
    fresh();
    down(Key.Ctrl); down(Key.Meta);
    hotkey.syncPhysical(true); hotkey.syncPhysical(false);
    assert.deepEqual(log, ['press']);
    hotkey.syncPhysical(false);
    assert.deepEqual(log, ['press', 'release']);
  });
  await t.test('dead hook is restarted while the keys are held', () => {
    fresh();
    const before = hook.starts;
    hotkey.syncPhysical(true); hotkey.syncPhysical(true); hotkey.syncPhysical(true);
    assert.deepEqual(log, ['press']);
    assert.equal(hook.starts, before + 1);
    hotkey.syncPhysical(false); hotkey.syncPhysical(false);
    assert.deepEqual(log, ['press', 'release']);
  });
});

test('settings: retired model is migrated, key survives, writes are whole', () => {
  fs.writeFileSync(path.join(dir, 'settings.json'), '\uFEFF' + JSON.stringify({ groqApiKey: 'k', llmModel: 'llama-3.3-70b-versatile' }));
  assert.equal(store.getSettings().llmModel, 'openai/gpt-oss-120b');
  for (let i = 0; i < 200; i++) store.saveSettings({ tone: 'formal' });
  assert.equal(store.getSettings().groqApiKey, 'k');
  assert.ok(!fs.existsSync(path.join(dir, 'settings.json.tmp')));
});

test('cleanup model fallback', async (t) => {
  const settings = { cleanupEnabled: true, groqApiKey: 'k', llmModel: 'custom-a', snippets: [] };
  const asked = [];
  await t.test('retired and rate-limited models are skipped, then remembered', async () => {
    net.fetch = async (_u, o) => {
      const { model } = JSON.parse(o.body);
      asked.push(model);
      if (model === 'custom-a') return reply(404, { error: { code: 'model_not_found' } });
      if (model.endsWith('120b')) return reply(429, 'slow down', { 'retry-after': '60' });
      return said('Meet at 4pm.');
    };
    const r = await cleanup.clean('meet at um 4pm', settings, { online: true });
    assert.equal(r.text, 'Meet at 4pm.');
    assert.equal(r.usedLLM, true);
    await cleanup.clean('meet at um 4pm', settings, { online: true });
    assert.deepEqual(asked, ['custom-a', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-20b']);
  });
  await t.test('a truncated or invented reply never replaces the spoken words', async () => {
    net.fetch = async () => reply(200, { choices: [{ finish_reason: 'length', message: { content: 'Half' } }] });
    let r = await cleanup.clean('one two three four five six seven eight nine', settings, { online: true });
    assert.equal(r.text, 'one two three four five six seven eight nine');
    net.fetch = async () => said('Sure, here is a lovely poem about spring flowers');
    r = await cleanup.clean('write a poem', settings, { online: true });
    assert.equal(r.text, 'write a poem');
  });
});
