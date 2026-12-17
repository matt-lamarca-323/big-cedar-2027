// Big Cedar 2027 — GolfKit proxy (Cloudflare Worker).
//
// Why this exists: live.html is a public static page, so it can't hold the GolfKit key.
// This worker holds it (as the secret GOLFKIT_API_KEY) and makes the calls for the app.
//
// Cost guards, in order — a request is refused (no GolfKit call, $0) unless ALL pass:
//   1. Origin is the trip site (or localhost while testing).
//   2. The GPS switch in the app's Setup is ON (read live from Firestore meta/config.gps.on,
//      or test_meta/config in test mode). Switch off  ->  every request is refused here.
//   3. Today's call count is under DAILY_CAP (needs the CAP KV binding; see README).
// Plays-like is only fetched when Setup's "plays-like" option is also on.
//
// POST /yardage  {mode:'prod'|'test', rid:'r1', hole:7, lat, lon, plays:true|false}
//  -> {ok:true, front, center, back, playsLike, elevFt, cost, balance}  or  {ok:false, code, message}

const API = 'https://api.golfkit.dev/v1/tools/';
const FIRESTORE = 'https://firestore.googleapis.com/v1/projects/big-cedar-2027/databases/(default)/documents/';
const ORIGINS = ['https://matt-lamarca-323.github.io', 'http://localhost:8099', 'http://127.0.0.1:8099'];
const BIG_CEDAR = { lat: 36.585, lon: -93.270 };   // search centre for course lookups
const COURSES = {                                  // round id -> names to try, best first
  r1: ["Payne's Valley", 'Paynes Valley', 'Payne Valley'],
  r2: ['Mountain Top', 'Top of the Rock'], r4: ['Mountain Top', 'Top of the Rock'],
  r3: ['Ozarks National'], r5: ['Cliffhangers', 'Cliff Hangers'], r6: ['Buffalo Ridge'],
};
let lastSearch = null;                             // raw search replies, returned in debug mode

const cors = origin => ({
  'access-control-allow-origin': origin || ORIGINS[0],
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400',
  'vary': 'Origin',
});
const json = (obj, status, origin) => new Response(JSON.stringify(obj), {
  status: status || 200, headers: { 'content-type': 'application/json', ...cors(origin) },
});
const no = (code, message, status, origin) => json({ ok: false, code, message }, status || 400, origin);

async function gk(env, tool, body) {
  const r = await fetch(API + tool, {
    method: 'POST',
    headers: { 'authorization': 'Bearer ' + env.GOLFKIT_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { status: r.status, body: j || {} };
}

// The GolfKit docs don't list the response fields for these tools, so look for them by name.
function pick(obj, names) {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of Object.keys(obj)) {
    const v = obj[k], lk = k.toLowerCase();
    if (names.includes(lk)) {
      if (typeof v === 'number') return Math.round(v);
      if (v && typeof v === 'object') {          // e.g. front: {yards: 142}
        const y = v.yards ?? v.yds ?? v.distance ?? v.value;
        if (typeof y === 'number') return Math.round(y);
      }
    }
  }
  for (const k of Object.keys(obj)) {            // one level down (data.distances.front …)
    const v = obj[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) { const f = pick(v, names); if (f != null) return f; }
  }
  return null;
}

async function gpsSettings(mode) {
  const coll = mode === 'test' ? 'test_meta' : 'meta';
  const r = await fetch(FIRESTORE + coll + '/config');
  if (!r.ok) return { on: false, plays: false };
  const d = await r.json();
  const g = d.fields && d.fields.gps && d.fields.gps.mapValue && d.fields.gps.mapValue.fields || {};
  const ids = d.fields && d.fields.gpsCourseIds && d.fields.gpsCourseIds.mapValue && d.fields.gpsCourseIds.mapValue.fields || {};
  const idOf = {}; for (const k in ids) { const v = ids[k]; const n = v.integerValue ?? v.stringValue; if (n) idOf[k] = Number(n); }
  return { on: !!(g.on && g.on.booleanValue), plays: !!(g.plays && g.plays.booleanValue), ids: idOf };
}

async function courseId(env, rid, override) {
  if (override && override[rid]) return override[rid];
  const key = 'course:' + rid;
  if (env.CAP) { const hit = await env.CAP.get(key); if (hit) return Number(hit); }
  let first = null; lastSearch = [];
  for (const q of COURSES[rid]) {
    const r = await gk(env, 'search_courses', { query: q, latitude: BIG_CEDAR.lat, longitude: BIG_CEDAR.lon, radiusKm: 40, limit: 3 });
    lastSearch.push({ q, status: r.status, body: r.body });
    const hit = r.body && r.body.data && r.body.data.results && r.body.data.results[0];
    first = hit ? (hit.id ?? hit.courseId) : null;           // GolfKit returns it as "id"
    if (first != null) break;
  }
  if (first == null) return null;
  if (env.CAP) await env.CAP.put(key, String(first));   // ids may be stored (GolfKit terms); no course data
  return Number(first);
}

async function underCap(env, calls) {
  if (!env.CAP) return true;                       // no KV bound: GolfKit's prepaid balance is the only cap
  const cap = Number(env.DAILY_CAP || 300);
  const key = 'calls:' + new Date().toISOString().slice(0, 10);
  const n = Number(await env.CAP.get(key) || 0);
  if (n + calls > cap) return false;
  await env.CAP.put(key, String(n + calls), { expirationTtl: 60 * 60 * 48 });
  return true;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '';
    const okOrigin = ORIGINS.includes(origin);
    if (req.method === 'OPTIONS') return new Response(null, { status: okOrigin ? 204 : 403, headers: okOrigin ? cors(origin) : {} });  // 204 must have no body
    if (!okOrigin) return no('origin', 'Not allowed', 403);
    const path = new URL(req.url).pathname;
    if (req.method !== 'POST' || (path !== '/yardage' && path !== '/hole' && path !== '/greenslope')) return no('route', 'POST /yardage or /hole only', 404, origin);
    if (!env.GOLFKIT_API_KEY) return no('nokey', 'GolfKit key not set on the worker', 500, origin);

    let b; try { b = await req.json(); } catch (e) { return no('body', 'Bad JSON', 400, origin); }
    const mode = b.mode === 'test' ? 'test' : 'prod';
    const hole = Number(b.hole), lat = Number(b.lat), lon = Number(b.lon);
    if (!COURSES[b.rid] || !(hole >= 1 && hole <= 18) || !isFinite(lat) || !isFinite(lon)) return no('input', 'Bad round/hole/position', 400, origin);

    const s = await gpsSettings(mode);
    if (!s.on) return no('off', 'GPS is switched off in Setup', 403, origin);   // switch off -> $0
    const wantPlays = !!b.plays && s.plays;
    if (!(await underCap(env, wantPlays ? 2 : 1))) return no('cap', 'Daily GPS limit reached', 429, origin);

    const cid = await courseId(env, b.rid, s.ids);
    if (cid == null) return b.debug ? json({ ok: false, code: 'course', search: lastSearch }, 502, origin) : no('course', 'Course not found in GolfKit', 502, origin);

    if (path === '/greenslope') {                 // test mode only for now: does GolfKit have a green survey here?
      if (mode !== 'test') return no('testonly', 'Only in test mode', 403, origin);
      const h = await gk(env, 'get_green_slope', { courseId: cid, hole });
      return json({ ok: h.status === 200, status: h.status, raw: h.body }, 200, origin);
    }
    if (path === '/hole') {                       // test mode helper: where is this hole's tee / green?
      if (mode !== 'test') return no('testonly', 'Only in test mode', 403, origin);
      const h = await gk(env, 'get_hole', { courseId: cid, hole });
      if (h.status !== 200) return no('golfkit', (h.body.error && h.body.error.message) || 'GolfKit error', 502, origin);
      return json({ ok: true, raw: b.debug ? h.body : undefined }, 200, origin);
    }
    const at = { courseId: cid, hole, latitude: lat, longitude: lon };
    const [gd, pl] = await Promise.all([
      gk(env, 'get_green_distances', at),
      wantPlays ? gk(env, 'get_plays_like', at) : Promise.resolve(null),
    ]);
    if (gd.status === 402) return no('credit', 'GolfKit credit is used up', 402, origin);
    if (gd.status !== 200) {
      const e = gd.body.error || {}, msg = e.message || ('GolfKit error ' + gd.status);
      const far = /^wrong_hole/.test(msg) || e.code === 'wrong_hole';
      const m = msg.match(/is (\d+) yards from/), yds = m ? Number(m[1]) : null;
      return json({ ok: false, code: far ? 'far' : 'golfkit', charged: e.charged === true,
        message: far ? (yds && yds > 2000 ? 'You’re not at the course — yardages work once you’re on the hole.'
                                          : `You don’t look like you’re on hole ${hole} — check the hole number.`)
                     : msg }, 200, origin);
    }

    const d = gd.body.data || {}, p = pl && pl.status === 200 ? (pl.body.data || {}) : null;
    const usage = (pl && pl.body && pl.body.usage) || gd.body.usage || {};
    const cost = ((gd.body.usage && gd.body.usage.costMicros) || 0) + ((pl && pl.body.usage && pl.body.usage.costMicros) || 0);
    return json({
      ok: true,
      front: pick(d, ['front']), center: pick(d, ['center', 'centre', 'middle']), back: pick(d, ['back']),
      playsLike: p ? pick(p, ['playslike', 'plays_like', 'playslikeyards', 'adjusted', 'adjustedyards']) : null,
      elevFt: p ? pick(p, ['elevationchangeft', 'elevationchange', 'elevft', 'deltaft']) : null,
      cost: cost / 1e6, balance: usage.balanceMicros != null ? usage.balanceMicros / 1e6 : null,
      raw: b.debug ? { green: gd.body, plays: pl && pl.body } : undefined,
    }, 200, origin);
  },
};
