# GPS yardages proxy (GolfKit)

The live app can't hold the GolfKit key (the site is public), so this small Cloudflare Worker
holds it and makes the calls. Free Cloudflare plan: 100,000 requests/day, no card.

## Cost guards
A tap only spends GolfKit credit if **all** of these pass, otherwise the worker refuses for $0:
1. The request comes from the trip site (or localhost).
2. **The GPS switch in Setup is on** — the worker reads it live from Firestore on every request.
3. Today's calls are under `DAILY_CAP` (default 300) — needs the `CAP` KV namespace.

The app also only calls when someone taps **📍 Yardages**, and reuses the last answer if they
haven't moved ~10 yards on the same hole. GolfKit has no card on file, so the prepaid balance is
a hard stop too.

## One-time deploy (Matty)
```
cd worker
npx wrangler login                       # opens the browser, free Cloudflare account
npx wrangler kv namespace create CAP     # paste the printed id into wrangler.toml, uncomment the block
npx wrangler secret put GOLFKIT_API_KEY  # paste the key when prompted (never commit it)
npx wrangler deploy                      # prints https://big-cedar-gps.<you>.workers.dev
```
Deployed: https://big-cedar-gps.rkfd-bigcedar27.workers.dev (set in firebase-config.js).
Put that URL in `firebase-config.js` as `window.GPS_PROXY`, push, then flip the switch in Setup.

## Course ids
The worker looks each course up once with `search_courses` (about $0.001) and caches the id in KV.
If it picks the wrong course, set the id by hand in Firestore `meta/config.gpsCourseIds` (e.g. `{r1: 12345}`).
