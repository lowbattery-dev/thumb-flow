// Optional name and email, typed in by the user. Not linked to the install id.
// The app keeps the token, so only the person who signed up can remove the entry.
import { UUID, handler, redis, reply, today } from './_db.mjs';

export const POST = handler(async ({ token, name, email }) => {
  name = String(name || '').trim().slice(0, 80);
  email = String(email || '').trim().toLowerCase();
  if (!UUID.test(token)) return reply(400, { error: 'bad request' });
  if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) {
    return reply(400, { error: 'That email address does not look right.' });
  }
  await redis(['HSET', 'signups', token, JSON.stringify({ name, email, at: today() })]);
  return reply(200, { ok: true });
});

export const DELETE = handler(async ({ token }) => {
  if (!UUID.test(token)) return reply(400, { error: 'bad request' });
  await redis(['HDEL', 'signups', token]);
  return reply(200, { ok: true });
});
