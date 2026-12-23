// The once-a-day "this install is in use" message from people who said yes.
// The country comes from Vercel's own header. The IP address is never stored.
import { UUID, handler, redis, reply, today } from './_db.mjs';

const OS = /^(Windows (10|11)|macOS( \d{1,2})?|Linux)$/;

export const POST = handler(async ({ id, version, os }, req) => {
  if (!UUID.test(id) || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version) || !OS.test(os)) {
    return reply(400, { error: 'bad request' });
  }
  const header = req.headers.get('x-vercel-ip-country') || '';
  const country = /^[A-Z]{2}$/.test(header) ? header : '??';
  const day = today();
  await redis(
    ['HSETNX', 'first', id, day],
    ['HSET', 'seen', id, JSON.stringify([day, version, os, country])],
    ['PFADD', `day:${day}`, id]
  );
  return reply(200, { ok: true });
});

// sent when someone turns counting off: their record goes away
export const DELETE = handler(async ({ id }) => {
  if (!UUID.test(id)) return reply(400, { error: 'bad request' });
  await redis(['HDEL', 'first', id], ['HDEL', 'seen', id]);
  return reply(200, { ok: true });
});
