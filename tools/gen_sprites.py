#!/usr/bin/env python3
"""Makes sprites with Ming-Image and cleans them for the game. Needs Python 3 with Pillow.

  tools/gen_sprites.py NAME...        make candidates for these sprites
  tools/gen_sprites.py --missing      make candidates for every sprite in the prompt file that has no PNG yet
  tools/gen_sprites.py --pick NAME N  use candidate N (from 1)
  tools/gen_sprites.py --sheet OUT NAME...   draw a contact sheet beside current sprites

Prompts, seeds and choices live in assets/sprite-prompts.json, so any sprite can be made again.
SPRITE_SERVER sets the server (default http://compute2:3000).
"""
import base64, io, json, os, sys, urllib.request, zlib
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
FILE, CAND, OUT = ROOT / 'assets/sprite-prompts.json', ROOT / 'assets/candidates', ROOT / 'assets/sprites'
SERVER, COUNT = os.environ.get('SPRITE_SERVER', 'http://compute2:3000'), 2


def load(): return json.loads(FILE.read_text())
def save(d): FILE.write_text(json.dumps(d, indent=1, ensure_ascii=False) + '\n')


def fetch(name, entry, styles):
    seed = entry.get('seed', zlib.crc32(name.encode()) % 1000000)
    prompt = f'<sd_cpp_extra_args>{json.dumps({"seed": seed})}</sd_cpp_extra_args>' + styles[entry['kind']] + ' ' + entry['prompt']
    body = json.dumps({'model': 'ming02', 'prompt': prompt, 'size': '512x512', 'n': COUNT}).encode()
    req = urllib.request.Request(SERVER + '/v1/images/generations', body, {'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=1500) as r:
        return name, [base64.b64decode(x['b64_json']) for x in json.load(r)['data']]


def regions(mask, w, h):
    seen, out = bytearray(w * h), []
    for s in range(w * h):
        if mask[s] and not seen[s]:
            seen[s] = 1; q = [s]
            for c in q:
                x = c % w
                for n in ((c - 1) if x else -1, (c + 1) if x < w - 1 else -1, c - w, c + w):
                    if 0 <= n < w * h and mask[n] and not seen[n]: seen[n] = 1; q.append(n)
            out.append(q)
    return out


def clean(png, size):
    """Cut the figure out (real alpha or painted white), shrink it, and give it hard edges and a dark rim."""
    im = Image.open(io.BytesIO(png)).convert('RGBA'); w, h = im.size; px = list(im.get_flattened_data())
    # The backdrop is whatever colour the border has; white gaps inside the figure count as well.
    rim = sorted(px[c] for c in range(w * h) if c < w or c >= w * (h - 1) or c % w in (0, w - 1)); er, eg, eb = rim[len(rim) // 2][:3]
    pale = [a < 128 or (min(r, g, b) > 200 and max(r, g, b) - min(r, g, b) < 30) or abs(r - er) + abs(g - eg) + abs(b - eb) < 40 for r, g, b, a in px]
    back = bytearray(w * h)
    for reg in regions(pale, w, h):
        edge = any(c < w or c >= w * (h - 1) or c % w in (0, w - 1) for c in reg)
        hole = len(reg) > 60 and sum(sum(px[c][:3]) / 3 if px[c][3] >= 128 else 255 for c in reg) / len(reg) > 244
        if edge or hole:
            for c in reg: back[c] = 1
    solid = [not back[c] and not any(0 <= n < w * h and back[n] for n in (c - 1, c + 1, c - w, c + w)) for c in range(w * h)]
    parts = regions(solid, w, h)
    if not parts: raise ValueError('nothing left after removing the background')
    big, keep = max(map(len, parts)), bytearray(w * h)
    for p in parts:
        if len(p) >= big * 0.01:
            for c in p: keep[c] = 255
    im.putalpha(Image.frombytes('L', (w, h), bytes(keep))); im = im.crop(im.getchannel('A').getbbox())
    f = (size - 4) / max(im.size); im = im.convert('RGBa').resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.BOX).convert('RGBA')
    o = Image.new('RGBA', (size, size)); o.paste(im, ((size - im.width) // 2, size - 2 - im.height)); q = o.load()
    on = {(x, y) for y in range(size) for x in range(size) if q[x, y][3] >= 110}
    for y in range(size):
        for x in range(size):
            if (x, y) in on: q[x, y] = q[x, y][:3] + (255,)
            elif any(n in on for n in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))): q[x, y] = (12, 10, 14, 255)
            else: q[x, y] = (0, 0, 0, 0)
    return o


def finish(job):
    name, raws, size = job
    for i, raw in enumerate(raws, 1):
        (CAND / f'{name}.{i}.raw.png').write_bytes(raw); clean(raw, size).save(CAND / f'{name}.{i}.png')
    return name


def pick(name, n):
    Image.open(CAND / f'{name}.{n}.png').save(OUT / f'{name}.png', optimize=True)
    d = load(); e = d['sprites'][name]; e.setdefault('seed', zlib.crc32(name.encode()) % 1000000); e['pick'] = n; save(d)


def generate(names):
    d = load(); CAND.mkdir(exist_ok=True); done = 0
    try: urllib.request.urlopen(SERVER + '/v1/models?kind=image', timeout=10).close()
    except OSError as e: sys.exit(f'Cannot reach the image server at {SERVER}: {e}. No files changed.')
    with ProcessPoolExecutor(4) as cpu, ThreadPoolExecutor(3) as net:
        jobs = [net.submit(fetch, n, d['sprites'][n], d['styles']) for n in names]
        for f in [cpu.submit(finish, (*j.result(), 128 if d['sprites'][j.result()[0]].get('big') else 64)) for j in jobs]:
            name = f.result(); done += 1; print(f'{done}/{len(names)} {name}', flush=True)
            if not (OUT / f'{name}.png').exists(): pick(name, 1)


def sheet(out, names, refs=('m_orc', 'player_dwarf', 'i_sword')):
    items = [(r, OUT / f'{r}.png') for r in refs] + [(f'{n} {i}', CAND / f'{n}.{i}.png') for n in names for i in range(1, COUNT + 1)]
    items = [(n, p) for n, p in items if p.exists()]; cols, cw = 8, 140
    im = Image.new('RGBA', (cols * cw, -(-len(items) // cols) * (cw + 14)), (84, 78, 72, 255)); d = ImageDraw.Draw(im)
    for k, (n, p) in enumerate(items):
        x, y = k % cols * cw, k // cols * (cw + 14); s = Image.open(p).convert('RGBA').resize((128, 128), Image.NEAREST)
        im.paste(s, (x + 6, y + 18), s); d.text((x + 4, y + 2), n, fill='white')
    im.save(out)


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == '--pick': pick(a[1], int(a[2]))
    elif a[0] == '--sheet': sheet(a[1], a[2:])
    elif a[0] == '--missing': generate([n for n in load()['sprites'] if not (OUT / f'{n}.png').exists()])
    else: generate(a)
