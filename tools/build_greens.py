"""Pre-compute green slopes for the Big Cedar courses — free data only.

  Green outlines + hole lines : OpenStreetMap (Overpass API), ODbL
  Elevations                  : USGS 3D Elevation Program 1 m lidar via the 3DEPElevation
                                ImageServer getSamples service (public domain), hundreds of points per request

Writes ../greens.js     (GREENS[rid][hole] = {pct, fall, cmp, rise, tier, pin, area})
   and ../greenmaps.js  (GREENMAPS[rid][hole] = height grid turned so the approach is at the bottom)

  python tools/build_greens.py <cache_dir>

The cache dir keeps the Overpass reply and every elevation lookup, so re-runs are quick.
"""
import json, math, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np

CACHE = sys.argv[1] if len(sys.argv) > 1 else '.'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'greens.js')
UA = {'User-Agent': 'big-cedar-trip-app (green slope build)'}
BBOX = (36.535, -93.225, 36.600, -93.160)          # Payne's, Buffalo Ridge, Mountain Top, Ozarks National
STEP = 2.0                                           # metres between elevation samples
OVERPASS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter',
            'https://overpass.kumi.systems/api/interpreter',
            'https://overpass.private.coffee/api/interpreter',
            'https://overpass-api.de/api/interpreter']

# scorecard (from courses.js) to check the OSM hole numbering against
CARD = {
  'r1': dict(par=[4,3,4,5,3,4,4,5,4,3,4,4,5,4,4,3,4,5], yds=[483,267,334,544,188,444,368,567,429,183,429,341,653,421,456,224,487,552]),
  'r3': dict(par=None, yds=[517,167,345,446,352,216,543,178,597,469,531,254,480,450,407,481,144,459]),
  'r6': dict(par=None, yds=[578,471,405,195,449,353,245,524,198,377,158,477,462,615,366,425,165,573]),
  'r2': dict(par=[3]*13, yds=[105,221,151,82,110,119,123,196,140,195,200,175,95]),
}
NAME = {'r1': "Payne's Valley", 'r2': 'Mountain Top', 'r3': 'Ozarks National', 'r6': 'Buffalo Ridge'}

def M(a, b):   # metres between (lat, lon) points
  return math.hypot((a[0]-b[0])*111320, (a[1]-b[1])*111320*math.cos(math.radians(a[0])))

def overpass():
  f = os.path.join(CACHE, 'osm_greens.json')
  if os.path.exists(f): return json.load(open(f))
  s, w, n, e = BBOX
  q = f'[out:json][timeout:60];(way["golf"="hole"]({s},{w},{n},{e});way["golf"="green"]({s},{w},{n},{e}););out geom tags;'
  for attempt in range(6):                          # the public servers are often busy: retry with a pause
    for url in OVERPASS:
      try:
        req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers=UA)
        d = json.load(urllib.request.urlopen(req, timeout=120))
        json.dump(d, open(f, 'w')); return d
      except Exception as ex: print('overpass', url, ex)
    time.sleep(20)
  sys.exit('Overpass unavailable — try again later')

def chains(holes):
  """Follow hole n's green to hole n+1's tee to split the area's holes into courses."""
  byref = {}
  for h in holes:
    if h['ref'].isdigit(): byref.setdefault(int(h['ref']), []).append(h)
  used, out = set(), []
  for start in byref.get(1, []):
    ch = [start]; used.add(start['id'])
    while True:
      k = int(ch[-1]['ref']) + 1
      cand = [q for q in byref.get(k, []) if q['id'] not in used]
      if not cand: break
      q = min(cand, key=lambda q: M(ch[-1]['green'], q['tee']))
      if M(ch[-1]['green'], q['tee']) > (900 if k == 10 else 450): break
      ch.append(q); used.add(q['id'])
    out.append(ch)
  return out

def match(ch):
  """Which round's scorecard does this chain of holes fit best?"""
  best = None
  for rid, c in CARD.items():
    if len(c['yds']) != len(ch): continue
    err = sum(abs(h['yds'] - c['yds'][i]) for i, h in enumerate(ch)) / len(ch)
    if best is None or err < best[1]: best = (rid, err)
  return best

_elev_cache = {}
def elev_cache_load():
  f = os.path.join(CACHE, 'epqs.json')
  if os.path.exists(f): _elev_cache.update(json.load(open(f)))
def elev_cache_save():
  json.dump(_elev_cache, open(os.path.join(CACHE, 'epqs.json'), 'w'))
def elev(pt):
  k = f'{pt[0]:.6f},{pt[1]:.6f}'
  if k in _elev_cache: return _elev_cache[k]
  u = f'https://epqs.nationalmap.gov/v1/json?x={pt[1]:.6f}&y={pt[0]:.6f}&units=Feet&wkid=4326&includeDate=false'
  for i in range(5):
    try:
      v = float(json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30))['value'])
      if v > -1000: _elev_cache[k] = v; return v
    except Exception: time.sleep(1 + i)
  return None

SAMPLES = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples'
def elev_many(pts):
  """Elevations in metres for a list of (lat, lon), batched; None where there's no data."""
  out = [None] * len(pts)
  for i0 in range(0, len(pts), 400):
    chunk = pts[i0:i0+400]
    body = urllib.parse.urlencode({'geometry': json.dumps({'points': [[p[1], p[0]] for p in chunk], 'spatialReference': {'wkid': 4326}}),
                                   'geometryType': 'esriGeometryMultipoint', 'returnFirstValueOnly': 'true', 'f': 'json'}).encode()
    for attempt in range(5):
      try:
        d = json.load(urllib.request.urlopen(urllib.request.Request(SAMPLES, data=body, headers=UA), timeout=45))
        for smp in d['samples']:
          try: out[i0 + smp['locationId']] = float(smp['value'])
          except (TypeError, ValueError): pass
        break
      except Exception as ex: print('  samples retry', ex); time.sleep(3 + 3*attempt)
  return out

def inside(lat, lon, poly):
  c = False; j = len(poly) - 1
  for i in range(len(poly)):
    yi, xi = poly[i]; yj, xj = poly[j]
    if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi: c = not c
    j = i
  return c

def slope(poly, approach_from):
  """Best-fit plane + local gradients over a 2 m grid inside the green outline."""
  lat0 = sum(p[0] for p in poly) / len(poly); lon0 = sum(p[1] for p in poly) / len(poly)
  ky, kx = 111320, 111320 * math.cos(math.radians(lat0))
  ys = [(p[0]-lat0)*ky for p in poly]; xs = [(p[1]-lon0)*kx for p in poly]
  grid = {}
  for gx in np.arange(min(xs), max(xs)+STEP, STEP):
    for gy in np.arange(min(ys), max(ys)+STEP, STEP):
      lat, lon = lat0 + gy/ky, lon0 + gx/kx
      if inside(lat, lon, poly): grid[(round(gx/STEP), round(gy/STEP))] = (lat, lon)
  zs = elev_many(list(grid.values()))                              # metres
  pts = [(i*STEP, j*STEP, z) for (i, j), z in zip(grid.keys(), zs) if z is not None]
  if len(pts) < 12: return None
  A = np.array([[x, y, 1] for x, y, _ in pts]); Z = np.array([z for *_, z in pts])
  (a, b, _), *_ = np.linalg.lstsq(A, Z, rcond=None)
  pct = 100 * math.hypot(a, b)
  down = (math.degrees(math.atan2(-a, -b)) + 360) % 360          # compass bearing the green falls toward
  ap = (math.degrees(math.atan2((lon0-approach_from[1])*kx, (lat0-approach_from[0])*ky)) + 360) % 360
  rel = (down - ap + 360) % 360                                    # 0 = away from you (to the back)
  fall = 'back' if rel < 45 or rel >= 315 else 'right' if rel < 135 else 'front' if rel < 225 else 'left'
  # local slope from neighbouring cells
  Zg = {k: z for k, z in zip(grid.keys(), zs) if z is not None}; loc = []
  for (i, j), z in Zg.items():
    if (i+1, j) in Zg and (i, j+1) in Zg:
      loc.append(100 * math.hypot(Zg[(i+1, j)]-z, Zg[(i, j+1)]-z) / STEP)
  loc = np.array(loc) if loc else np.array([pct])
  zz = np.array(list(Zg.values()))
  return dict(pct=round(pct, 1), fall=fall, cmp=['N','NE','E','SE','S','SW','W','NW'][round(down/45) % 8],
              rise=round((zz.max()-zz.min())/0.3048, 1), tier=bool((loc > 8).mean() >= 0.05),
              pin=int(round(100*(loc <= 3).mean())), p95=round(float(np.percentile(loc, 95)), 1),
              area=round(len(pts)*STEP*STEP*1.19599))

B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
def heat(poly, approach_from, step=1.5):
  """Height grid in the approach frame: rows run back (top) to front, columns left to right.
  Heights are cm above the green's low point, 2 base-36 chars per cell, '--' = off the green."""
  lat0 = sum(p[0] for p in poly) / len(poly); lon0 = sum(p[1] for p in poly) / len(poly)
  ky, kx = 111320, 111320 * math.cos(math.radians(lat0))
  ap = math.atan2((lon0-approach_from[1])*kx, (lat0-approach_from[0])*ky)       # radians, compass
  dx, dy = math.sin(ap), math.cos(ap)          # toward the back of the green
  rx, ry = math.cos(ap), -math.sin(ap)         # to the right, seen from the approach
  uv = [(((p[1]-lon0)*kx)*rx + ((p[0]-lat0)*ky)*ry, ((p[1]-lon0)*kx)*dx + ((p[0]-lat0)*ky)*dy) for p in poly]
  umin, umax = min(u for u, _ in uv), max(u for u, _ in uv); vmin, vmax = min(v for _, v in uv), max(v for _, v in uv)
  W = int(math.ceil((umax-umin)/step)) + 1; H = int(math.ceil((vmax-vmin)/step)) + 1
  cells, ll = [], []
  for r in range(H):                            # r = 0 is the back
    v = vmax - r*step
    for c in range(W):
      u = umin + c*step
      inside_uv = inside(v, u, [(q[1], q[0]) for q in uv])
      cells.append(inside_uv)
      if inside_uv:
        x, y = u*rx + v*dx, u*ry + v*dy
        ll.append((lat0 + y/ky, lon0 + x/kx))
  zs = iter(elev_many(ll)); Z = [next(zs) if ins else None for ins in cells]
  lo = min(z for z in Z if z is not None)
  enc = ''.join('--' if z is None else (lambda n: B36[n//36] + B36[n%36])(min(1295, int(round((z-lo)*100)))) for z in Z)
  m = dict(lat=round(lat0, 7), lon=round(lon0, 7), brg=round(math.degrees(ap) % 360, 1),
           s=step, u0=round(umin, 2), v0=round(vmax, 2), w=W, h=H, z=enc)
  m['o'] = outline(poly, m)
  return m

def outline(poly, m):
  """Green outline in grid units (col, row), for a smooth edge on the map."""
  ky, kx = 111320, 111320 * math.cos(math.radians(m['lat'])); a = math.radians(m['brg'])
  out = []
  for lat, lon in poly:
    x, y = (lon-m['lon'])*kx, (lat-m['lat'])*ky
    u, v = x*math.cos(a) - y*math.sin(a), x*math.sin(a) + y*math.cos(a)
    out += [round((u-m['u0'])/m['s'], 2), round((m['v0']-v)/m['s'], 2)]
  return out

def outlines_only():
  """Add outlines to an existing greenmaps.js from the cached OSM reply (no elevation calls)."""
  path = OUT.replace('greens.js', 'greenmaps.js'); txt = open(path, encoding='utf-8').read()
  head, body = txt.split('export const GREENMAPS = ', 1); maps = json.loads(body.rstrip().rstrip(';'))
  els = overpass()['elements']
  greens = [[(p['lat'], p['lon']) for p in w['geometry']] for w in els if w.get('tags', {}).get('golf') == 'green' and len(w.get('geometry', [])) >= 4]
  lines = [[(p['lat'], p['lon']) for p in w['geometry']] for w in els if w.get('tags', {}).get('golf') == 'hole' and len(w.get('geometry', [])) >= 2]
  n = 0
  for rid, holes in maps.items():
    for hole, m in holes.items():
      g = min(greens, key=lambda g: M((sum(p[0] for p in g)/len(g), sum(p[1] for p in g)/len(g)), (m['lat'], m['lon'])))
      if M((sum(p[0] for p in g)/len(g), sum(p[1] for p in g)/len(g)), (m['lat'], m['lon'])) < 1: m['o'] = outline(g, m); n += 1
      ln = min(lines, key=lambda L: M(L[-1], (m['lat'], m['lon'])))      # the hole line that ends on this green: tee -> green
      if M(ln[-1], (m['lat'], m['lon'])) < 40: m['ln'] = [[round(a, 6), round(b, 6)] for a, b in ln]
  open(path, 'w', encoding='utf-8', newline='\n').write(head + 'export const GREENMAPS = ' + json.dumps(maps, separators=(',', ':')) + ';\n')
  print('outlines added:', n)

def main():
  d = overpass()
  holes, greens = [], []
  for w in d['elements']:
    g = [(p['lat'], p['lon']) for p in w.get('geometry', [])]; t = w.get('tags', {})
    if t.get('golf') == 'hole' and len(g) >= 2:
      holes.append(dict(id=w['id'], ref=t.get('ref', ''), tee=g[0], green=g[-1], prev=g[-2],
                        yds=round(sum(M(g[i], g[i+1]) for i in range(len(g)-1))*1.0936)))
    elif t.get('golf') == 'green' and len(g) >= 4:
      greens.append(dict(id=w['id'], poly=g, c=(sum(p[0] for p in g)/len(g), sum(p[1] for p in g)/len(g))))
  print(len(holes), 'holes,', len(greens), 'greens in OSM')
  out, maps = {}, {}
  for ch in chains(holes):
    m = match(ch)
    if not m or m[1] > 40: print('skip chain of', len(ch), m); continue
    rid = m[0]; print(f'{NAME[rid]}: {len(ch)} holes, scorecard fit ±{m[1]:.0f} yd')
    for h in ch:
      gr = [x for x in greens if inside(*h['green'], x['poly'])] or sorted(greens, key=lambda x: M(x['c'], h['green']))[:1]
      if not gr or M(gr[0]['c'], h['green']) > 60: print('  no green for', h['ref']); continue
      s = slope(gr[0]['poly'], h['prev'])
      if s:
        out.setdefault(rid, {})[int(h['ref'])] = s
        t0 = time.time(); maps.setdefault(rid, {})[int(h['ref'])] = heat(gr[0]['poly'], h['prev'])
        print(f"  {NAME[rid]} #{h['ref']}: {s['pct']}% {s['fall']}, map {maps[rid][int(h['ref'])]['w']}x{maps[rid][int(h['ref'])]['h']} in {time.time()-t0:.1f}s", flush=True)
  if 'r2' in out: out['r4'] = out['r2']                         # Mountain Top played twice
  if 'r2' in maps: maps['r4'] = maps['r2']
  hdr = ('// Green slopes, pre-computed by tools/build_greens.py — free data, no API calls at runtime.\n'
         '// Outlines: © OpenStreetMap contributors (ODbL). Elevation: USGS 3D Elevation Program 1 m lidar (public domain).\n'
         '// pct = best-fit slope %, fall = side it falls to seen from the approach, rise = ft high-to-low,\n'
         '// tier = >=5% of the green steeper than 8%, pin = % of green at or under 3%.\n')
  open(OUT, 'w', encoding='utf-8', newline='\n').write(hdr + 'export const GREENS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
  mhdr = ('// Green height maps, pre-computed by tools/build_greens.py (loaded only when a map is opened).\n'
          '// Outlines: © OpenStreetMap contributors (ODbL). Elevation: USGS 3D Elevation Program 1 m lidar (public domain).\n'
          '// Grid is turned so the approach is at the bottom: row 0 = back of the green. lat/lon = centre, brg = compass\n'
          '// bearing from the approach toward the back, s = cell size (m), u0/v0 = left/back edge offsets (m),\n'
          '// z = 2 base-36 chars per cell, cm above the green\'s low point, "--" = off the green.\n')
  open(OUT.replace('greens.js', 'greenmaps.js'), 'w', encoding='utf-8', newline='\n').write(mhdr + 'export const GREENMAPS = ' + json.dumps(maps, separators=(',', ':')) + ';\n')
  print('wrote', OUT, {k: len(v) for k, v in out.items()})

if __name__ == '__main__':
  if '--outlines-only' in sys.argv: sys.argv.remove('--outlines-only'); CACHE = sys.argv[1] if len(sys.argv) > 1 else '.'; outlines_only()
  else: main()
