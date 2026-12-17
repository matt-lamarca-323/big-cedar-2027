"""Pre-compute hole maps for the Big Cedar courses — free, public data only.

  Aerial photos      : USDA NAIP via the USGS National Map imagery service (public domain)
  Bunkers/water/green: OpenStreetMap (Overpass API), © OpenStreetMap contributors, ODbL
  Heights            : USGS 3D Elevation Program 1 m lidar, getSamples service (public domain)
  Hole lines         : from ../greenmaps.js (built by build_greens.py)

Each hole gets a frame turned so the tee is at the bottom and the green at the top:
  x = metres right of the tee->green line, y = metres from the back tee toward the green.

Writes ../holes/<rid>_<hole>.jpg  (aerial photo in that frame)
   and ../holes.js                 (HOLES[rid][hole] = frame, outlines, height grid)

  python tools/build_holes.py <cache_dir>
"""
import io, json, math, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

CACHE = sys.argv[1] if len(sys.argv) > 1 else '.'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
UA = {'User-Agent': 'big-cedar-trip-app (hole map build)'}
BBOX = (36.535, -93.225, 36.600, -93.160)
OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
            'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'
SAMPLES = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples'
R = 6378137.0
DEG = math.pi * R / 180            # metres per degree of latitude (same sphere as web mercator)
RES = 0.5                          # metres per output pixel
ZSTEP = 10.0                       # metres between height samples
BEHIND, BEYOND = 25.0, 40.0        # metres shown behind the back tee / past the green centre

def get(url, data=None, timeout=120, tries=5):
  for i in range(tries):
    try: return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=UA), timeout=timeout).read()
    except Exception as ex: print('  retry', url[:50], ex); time.sleep(4 + 6 * i)
  raise SystemExit('gave up: ' + url)

def overpass():
  f = os.path.join(CACHE, 'osm_holes.json')
  if os.path.exists(f): return json.load(open(f, encoding='utf-8'))
  s, w, n, e = BBOX
  q = (f'[out:json][timeout:90];(way["golf"~"^(bunker|green|fairway|water_hazard|lateral_water_hazard)$"]({s},{w},{n},{e});'
       f'way["natural"="water"]({s},{w},{n},{e}););out geom tags;')
  for attempt in range(6):
    for url in OVERPASS:
      try:
        d = json.loads(get(url, urllib.parse.urlencode({'data': q}).encode(), 150, 1))
        json.dump(d, open(f, 'w', encoding='utf-8')); return d
      except SystemExit: pass
      except Exception as ex: print('overpass', ex)
    time.sleep(20)
  raise SystemExit('Overpass unavailable — try again later')

def greenmaps():
  s = open(os.path.join(ROOT, 'greenmaps.js'), encoding='utf-8').read()
  return json.loads(s[s.index('{', s.index('GREENMAPS')):].rstrip().rstrip(';'))

class Frame:
  """Tee-at-bottom frame for one hole."""
  def __init__(s, tee, green, ln):
    s.lat0, s.lon0 = tee
    s.kx = DEG * math.cos(math.radians(s.lat0))
    ge, gn = s.en(*green)
    s.L = math.hypot(ge, gn)
    s.ue, s.un = ge / s.L, gn / s.L                       # up the screen (tee -> green)
    s.brg = (math.degrees(math.atan2(s.ue, s.un)) + 360) % 360
    lat = max([abs(s.xy(*p)[0]) for p in ln] + [0])
    s.w = min(170.0, max(85.0, lat + 75.0))               # half width
    s.y0, s.y1 = -BEHIND, s.L + BEYOND
  def en(s, lat, lon): return ((lon - s.lon0) * s.kx, (lat - s.lat0) * DEG)
  def xy(s, lat, lon):
    e, n = s.en(lat, lon)
    return (e * s.un - n * s.ue, e * s.ue + n * s.un)     # (right, up)
  def ll(s, x, y):
    e, n = x * s.un + y * s.ue, -x * s.ue + y * s.un
    return (s.lat0 + n / DEG, s.lon0 + e / s.kx)
  def inside(s, x, y, pad=0): return -s.w - pad <= x <= s.w + pad and s.y0 - pad <= y <= s.y1 + pad

def photo(fr, path):
  """Fetch a north-up NAIP image covering the frame, then turn it into the frame."""
  W, H = int(round(2 * fr.w / RES)), int(round((fr.y1 - fr.y0) / RES))
  corners = [fr.ll(x, y) for x in (-fr.w, fr.w) for y in (fr.y0, fr.y1)]
  la = [c[0] for c in corners]; lo = [c[1] for c in corners]
  latc = (min(la) + max(la)) / 2
  mx = lambda lon: R * math.radians(lon)
  my = lambda lat: R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
  x0, x1, y0, y1 = mx(min(lo)) - 20, mx(max(lo)) + 20, my(min(la)) - 20, my(max(la)) + 20
  k = 1 / math.cos(math.radians(latc))                   # mercator metres per ground metre here
  sres = 0.5                                             # ground metres per source pixel
  sw, sh = int((x1 - x0) / k / sres), int((y1 - y0) / k / sres)
  q = {'bbox': f'{x0},{y0},{x1},{y1}', 'bboxSR': 3857, 'imageSR': 3857, 'size': f'{sw},{sh}',
       'format': 'jpg', 'compression': 90, 'interpolation': 'RSP_BilinearInterpolation', 'f': 'image'}
  src = Image.open(io.BytesIO(get(NAIP + '?' + urllib.parse.urlencode(q)))).convert('RGB')
  sw, sh = src.size
  # source pixel of a frame point: via lat/lon -> mercator (affine enough over a hole)
  def sp(x, y):
    lat, lon = fr.ll(x, y)
    return ((mx(lon) - x0) / (x1 - x0) * sw, (y1 - my(lat)) / (y1 - y0) * sh)
  o = sp(-fr.w, fr.y1)                                   # output (0,0) = top-left = (-w, y1)
  ax = sp(-fr.w + RES, fr.y1); ay = sp(-fr.w, fr.y1 - RES)
  a, d = ax[0] - o[0], ax[1] - o[1]
  b, e = ay[0] - o[0], ay[1] - o[1]
  out = src.transform((W, H), Image.AFFINE, (a, b, o[0], d, e, o[1]), resample=Image.BICUBIC)
  out.save(path, 'JPEG', quality=74, optimize=True, progressive=True)
  return W, H

def heights(fr):
  xs = [-fr.w + i * ZSTEP for i in range(int(2 * fr.w / ZSTEP) + 1)]
  ys = [fr.y0 + j * ZSTEP for j in range(int((fr.y1 - fr.y0) / ZSTEP) + 1)]
  pts = [fr.ll(x, y) for y in ys for x in xs]
  out = [None] * len(pts)
  def batch(i0):
    chunk = pts[i0:i0 + 400]
    body = urllib.parse.urlencode({'geometry': json.dumps({'points': [[p[1], p[0]] for p in chunk], 'spatialReference': {'wkid': 4326}}),
                                   'geometryType': 'esriGeometryMultipoint', 'returnFirstValueOnly': 'true', 'f': 'json'}).encode()
    for smp in json.loads(get(SAMPLES, body, 60))['samples']:
      try: out[i0 + smp['locationId']] = float(smp['value'])
      except (TypeError, ValueError): pass
  with ThreadPoolExecutor(4) as ex: list(ex.map(batch, range(0, len(pts), 400)))
  good = [v for v in out if v is not None]
  base = min(good)
  return dict(nx=len(xs), ny=len(ys), zs=ZSTEP, zb=round(base, 2),
              z=','.join('' if v is None else str(round((v - base) * 10)) for v in out))   # decimetres above zb

def main():
  os.makedirs(os.path.join(ROOT, 'holes'), exist_ok=True)
  hc = os.path.join(CACHE, 'holes_cache.json')
  cache = json.load(open(hc, encoding='utf-8')) if os.path.exists(hc) else {}
  osm = overpass()['elements']
  feats = []
  for w in osm:
    t = w.get('tags', {}); g = w.get('geometry') or []
    if len(g) < 3: continue
    kind = {'bunker': 'b', 'green': 'g', 'fairway': 'f'}.get(t.get('golf'), 'w')
    feats.append((kind, [(p['lat'], p['lon']) for p in g]))
  GM = greenmaps(); out = {}
  for rid in GM:
    if rid == 'r4': continue                              # same course as r2
    out[rid] = {}
    for h, m in sorted(GM[rid].items(), key=lambda kv: int(kv[0])):
      key = f'{rid}_{h}'
      if 'ln' not in m: print('skip (no hole line)', key); continue
      fr = Frame(m['ln'][0], (m['lat'], m['lon']), m['ln'])
      if key not in cache:
        t = time.time()
        W, H = photo(fr, os.path.join(ROOT, 'holes', key + '.jpg'))
        cache[key] = dict(W=W, H=H, **heights(fr))
        json.dump(cache, open(hc, 'w', encoding='utf-8'))
        print(f'{key}: {round(fr.L / 0.9144)} yds  {W}x{H}px  {os.path.getsize(os.path.join(ROOT, "holes", key + ".jpg")) // 1024} KB  {time.time() - t:.0f}s', flush=True)
      c = cache[key]
      shapes = []
      for kind, poly in feats:
        P = [fr.xy(*p) for p in poly]
        if not any(fr.inside(x, y, 10) for x, y in P): continue
        if kind == 'g':                                   # only this hole's green
          cx = sum(p[0] for p in P) / len(P); cy = sum(p[1] for p in P) / len(P)
          if math.hypot(cx, cy - fr.L) > 35: continue
        shapes.append([kind] + [round(v, 1) for p in P for v in p])
      out[rid][h] = dict(lat=round(fr.lat0, 7), lon=round(fr.lon0, 7), brg=round(fr.brg, 3), L=round(fr.L, 1),
                         w=fr.w, y0=fr.y0, y1=round(fr.y1, 1), res=RES, W=c['W'], H=c['H'],
                         nx=c['nx'], ny=c['ny'], zs=c['zs'], zb=c['zb'], z=c['z'], s=shapes,
                         ln=[round(v, 1) for p in m['ln'] for v in fr.xy(*p)])
  js = ('// Hole maps, pre-computed by tools/build_holes.py (loaded only when a hole map is opened).\n'
        '// Photos: USDA NAIP via USGS The National Map (public domain). Outlines: © OpenStreetMap contributors (ODbL).\n'
        '// Heights: USGS 3D Elevation Program lidar (public domain).\n'
        '// Frame: x = metres right of the back-tee->green line, y = metres from the back tee toward the green;\n'
        '// photo holes/<rid>_<hole>.jpg spans x -w..w, y y0..y1 (top = y1), res m/px. z = decimetres above zb, rows from y0.\n'
        'export const HOLES = ' + json.dumps(out, separators=(',', ':')) + ';\n')
  open(os.path.join(ROOT, 'holes.js'), 'w', encoding='utf-8', newline='\n').write(js)
  print('holes:', sum(len(v) for v in out.values()), ' holes.js', len(js) // 1024, 'KB')

if __name__ == '__main__': main()
