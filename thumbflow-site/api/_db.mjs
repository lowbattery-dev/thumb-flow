// Upstash Redis over plain HTTPS. Files starting with _ are not public endpoints.
//   first    install id -> day it was first seen
//   seen     install id -> [last day, version, os, country]
//   day:<d>  HyperLogLog of the installs seen that day (a count, no ids inside)
//   signups  private token -> { name, email, at }
export async function redis(...commands) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('database is not connected');
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error(`database answered ${res.status}`);
  return (await res.json()).map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const today = (daysAgo = 0) => new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10);
export const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Reads a small JSON object, and turns anything unexpected into a plain error.
export const handler = (fn) => async (req) => {
  let body;
  try {
    const text = await req.text();
    body = text.length <= 1000 ? JSON.parse(text) : null;
  } catch { /* handled below */ }
  if (!body || typeof body !== 'object' || Object.values(body).some((v) => typeof v !== 'string')) return reply(400, { error: 'bad request' });
  try {
    return await fn(body, req);
  } catch (err) {
    console.error(err.message);
    return reply(503, { error: 'try again later' });
  }
};
