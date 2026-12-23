// Totals for the owner's stats page. Needs the STATS_KEY password.
import { createHash, timingSafeEqual } from 'node:crypto';
import { redis, reply, today } from './_db.mjs';

const DAYS = 30;
const hash = (s) => createHash('sha256').update(s).digest();

// Redis sends a hash as [key, value, key, value, ...]
function entries(flat) {
  const out = [];
  for (let i = 0; i < (flat || []).length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}
function tally(values) {
  const n = new Map();
  for (const v of values) n.set(v, (n.get(v) || 0) + 1);
  return [...n].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

export async function GET(req) {
  const key = process.env.STATS_KEY;
  if (!key) return reply(503, { error: 'STATS_KEY is not set' });
  const given = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!timingSafeEqual(hash(given), hash(key))) return reply(401, { error: 'wrong password' });

  try {
    const days = Array.from({ length: DAYS }, (_, i) => today(DAYS - 1 - i));
    const [first, seen, signups, ...counts] = await redis(
      ['HGETALL', 'first'], ['HGETALL', 'seen'], ['HGETALL', 'signups'],
      ...days.map((d) => ['PFCOUNT', `day:${d}`])
    );
    const installs = entries(seen).map(([, v]) => JSON.parse(v));
    const firstDays = entries(first).map(([, d]) => d);
    const since = (n) => installs.filter(([last]) => last >= today(n - 1));
    const month = since(DAYS);
    const people = new Map(); // one row per address, newest wins
    for (const p of entries(signups).map(([, v]) => JSON.parse(v)).sort((a, b) => a.at.localeCompare(b.at))) {
      people.set(p.email, p);
    }
    return reply(200, {
      installs: installs.length,
      active: { today: since(1).length, week: since(7).length, month: month.length },
      days: days.map((date, i) => ({ date, active: counts[i], added: firstDays.filter((d) => d === date).length })),
      countries: tally(month.map((x) => x[3])),
      versions: tally(month.map((x) => x[1])),
      systems: tally(month.map((x) => x[2])),
      signups: [...people.values()].reverse()
    });
  } catch (err) {
    console.error(err.message);
    return reply(503, { error: 'The database did not answer. Try again in a minute.' });
  }
}
