// The app's counting code against the website's real API (in-memory database).
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbflow-sharing-'));
const sent = [];
let online = true, loseAnswer = false;
const net = { fetch: async (url, o) => {
  if (!online) throw new Error('net::ERR_INTERNET_DISCONNECTED');
  sent.push([o.method, new URL(url).pathname, JSON.parse(o.body)]);
  const res = await fetch(url, o);
  if (loseAnswer) throw new Error('The operation was aborted due to timeout');
  return res;
} };
const app = { getPath: () => dir, getVersion: () => '1.7.0', isPackaged: false };
const load = Module._load;
Module._load = function (name, ...rest) { return name === 'electron' ? { app, net } : load.call(this, name, ...rest); };

test('counting users', async (t) => {
  const fake = await import('./fake-server.mjs');
  const { url, close } = await fake.start();
  t.after(close);
  process.env.THUMBFLOW_STATS_API = `${url}/api`;
  const store = require('../src/main/store');
  const sharing = require('../src/main/sharing');
  const stats = async (key = 'test') => {
    const res = await fetch(`${url}/api/stats`, { headers: { authorization: `Bearer ${key}` } });
    return { code: res.status, ...(await res.json()) };
  };
  const post = (p, body, method = 'POST') => fetch(`${url}/api/${p}`, { method, body: typeof body === 'string' ? body : JSON.stringify(body) }).then((r) => r.status);

  await t.test('the window that asks opens once, and nothing is sent without a yes', async () => {
    assert.equal(sharing.firstAsk(), true);
    assert.equal(sharing.firstAsk(), false);
    await sharing.sync();
    sharing.choose(false); await sharing.sync();
    assert.deepEqual(sent, []);
    assert.equal(sharing.status().sent, null);
  });

  await t.test('yes sends exactly what Settings shows, once a day', async () => {
    const shown = sharing.choose(true).sent;
    for (let i = 0; i < 5; i++) await sharing.sync();
    assert.deepEqual(sent, [['POST', '/api/ping', shown]]);
    assert.deepEqual(Object.keys(shown), ['id', 'version', 'os']);
    const s = await stats();
    assert.deepEqual([s.installs, s.active.today, s.days.at(-1).active, s.days.at(-1).added], [1, 1, 1, 1]);
    assert.deepEqual(s.countries, [{ name: 'BD', count: 1 }]);
    store.saveSharing({ lastSent: '2020-01-01' });
    await sharing.sync();
    assert.equal(sent.length, 2);
    assert.equal((await stats()).installs, 1);
  });

  await t.test('off while offline: the record is deleted once back online', async () => {
    online = false;
    sharing.choose(false); await sharing.sync();
    assert.equal(store.getSharing().forget.length, 1);
    online = true; await sharing.sync();
    assert.deepEqual(store.getSharing().forget, []);
    assert.equal((await stats()).installs, 0);
    assert.equal(fake.db.get('first').size, 0);
  });

  await t.test('switching quickly ends in the last state', async () => {
    for (let i = 0; i < 21; i++) sharing.choose(i % 2 === 0);
    await sharing.sync();
    assert.equal((await stats()).installs, 1);
    sharing.choose(false); await sharing.sync();
    assert.equal((await stats()).installs, 0);
  });

  await t.test('sign up, bad address, offline, remove', async () => {
    assert.match((await sharing.signUp({ name: 'A', email: 'nope' })).reason, /does not look right/);
    online = false;
    assert.match((await sharing.signUp({ name: 'A', email: 'a@example.com' })).reason, /No connection/);
    online = true;
    assert.deepEqual(await sharing.signUp({ name: ' A ', email: 'A@Example.com ' }), { ok: true });
    assert.equal(sharing.status().email, 'A@Example.com');
    assert.deepEqual((await stats()).signups.map((p) => [p.name, p.email]), [['A', 'a@example.com']]);
    assert.deepEqual(await sharing.removeSignUp(), { ok: true });
    assert.equal((await stats()).signups.length, 0);
    assert.equal(sharing.status().email, '');
  });

  await t.test('a sign-up whose answer got lost does not stay on the server', async () => {
    await sharing.sync();
    loseAnswer = true;
    assert.equal((await sharing.signUp({ name: 'A', email: 'a@example.com' })).ok, false);
    loseAnswer = false;
    assert.equal((await stats()).signups.length, 1);
    assert.deepEqual(await sharing.signUp({ name: 'A', email: 'a@example.com' }), { ok: true });
    await sharing.sync();
    assert.deepEqual(store.getSharing().forgetSignups, []);
    assert.equal(fake.db.get('signups').size, 1);
    await sharing.removeSignUp();
    assert.equal(fake.db.get('signups').size, 0);
  });

  await t.test('a development build sends nothing', async () => {
    delete process.env.THUMBFLOW_STATS_API;
    const before = sent.length;
    sharing.choose(true); await sharing.sync();
    assert.equal((await sharing.signUp({ email: 'a@example.com' })).ok, false);
    assert.equal(sent.length, before);
  });

  await t.test('server refuses junk and wrong passwords', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    for (const bad of ['', 'x', 'null', '[]', '{}', { id }, { id: 'x', version: '1.7.0', os: 'Linux' }, { id, version: '<b>', os: 'Linux' },
      { id, version: '1.7.0', os: 'evil' }, { id: [id], version: '1.7.0', os: 'Linux' }, 'x'.repeat(5000)]) {
      assert.equal(await post('ping', bad), 400, JSON.stringify(bad));
    }
    assert.equal(await post('ping', {}, 'DELETE'), 400);
    assert.equal(await post('signup', { token: id, email: 'a@b' }), 400);
    assert.equal((await stats('wrong')).code, 401);
    assert.equal((await stats('')).code, 401);
    assert.equal((await stats()).installs, 0);
    const key = process.env.STATS_KEY; process.env.STATS_KEY = '';
    assert.equal((await stats('')).code, 503);
    process.env.STATS_KEY = key;
    process.env.KV_REST_API_TOKEN = 'broken';
    assert.equal(await post('ping', { id, version: '1.7.0', os: 'Linux' }), 503);
    assert.equal((await stats()).code, 503);
  });
});
