// The website's real API and pages on localhost, with an in-memory Redis stand-in.
//   node test/fake-server.mjs   serves it with made-up numbers, password "test"
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = new URL('../thumbflow-site/', import.meta.url);
export const db = new Map();
const hash = (k) => db.get(k) || db.set(k, new Map()).get(k);
const commands = {
  HSETNX: (k, f, v) => (hash(k).has(f) ? 0 : (hash(k).set(f, v), 1)),
  HSET: (k, f, v) => { const isNew = !hash(k).has(f); hash(k).set(f, v); return isNew ? 1 : 0; },
  HDEL: (k, f) => (hash(k).delete(f) ? 1 : 0),
  HGETALL: (k) => [...hash(k)].flat(),
  PFADD: (k, id) => { hash(k).set(id, 1); return 1; },
  PFCOUNT: (k) => hash(k).size
};

export async function start({ country = 'BD' } = {}) {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const path = new URL(req.url, 'http://x').pathname;
    const send = (status, type, data) => { res.writeHead(status, { 'content-type': type }); res.end(data); };
    if (path === '/redis/pipeline') {
      if (req.headers.authorization !== 'Bearer db-token') return send(401, 'text/plain', '');
      return send(200, 'application/json', JSON.stringify(JSON.parse(body).map(([c, ...a]) => ({ result: commands[c](...a) }))));
    }
    const api = /^\/api\/([a-z]+)$/.exec(path);
    if (api) {
      const mod = await import(new URL(`api/${api[1]}.mjs`, site));
      if (!mod[req.method]) return send(405, 'text/plain', '');
      const out = await mod[req.method](new Request('http://localhost' + req.url, {
        method: req.method,
        headers: { ...req.headers, 'x-vercel-ip-country': country },
        body: body.length ? body : undefined
      }));
      return send(out.status, 'application/json', await out.text());
    }
    if (path === '/stats.html') return send(200, 'text/html; charset=utf-8', fs.readFileSync(new URL('stats.html', site)));
    send(404, 'text/plain', '');
  });
  await new Promise((r) => server.listen(Number(process.env.PORT) || 0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, { KV_REST_API_URL: `${url}/redis`, KV_REST_API_TOKEN: 'db-token', STATS_KEY: 'test' });
  return { url, close: () => { server.closeAllConnections(); server.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await start();
  const pick = (list, i) => list[(i * i + 3 * i) % list.length];
  const date = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < 240; i++) {
    const began = (i * 7) % 45, last = Math.min(began, i % 4 ? i % 3 : i % 29);
    hash('first').set(`u${i}`, date(began));
    hash('seen').set(`u${i}`, JSON.stringify([date(last), pick(['1.7.0', '1.7.0', '1.7.1'], i), pick(['Windows 11', 'Windows 11', 'Windows 10', 'Linux'], i),
      pick(['BD', 'US', 'IN', 'GB', 'DE', 'BR', 'PK', 'CA', 'FR', 'NG', '??'], i)]));
    for (let d = last; d <= began; d++) if ((i + d) % 3) hash(`day:${date(d)}`).set(`u${i}`, 1);
  }
  hash('signups').set('a', JSON.stringify({ name: 'Example Person', email: 'person@example.com', at: date(3) }));
  hash('signups').set('b', JSON.stringify({ name: '<img src=x onerror=alert(1)>', email: 'a.very.long.address.for.layout@subdomain.example.com', at: date(1) }));
  console.log(`${url}/stats.html`);
}
