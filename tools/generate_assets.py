#!/usr/bin/env python3
"""Procedural texture/art asset generator for Kang Parkir Simulator v3.

Generates (under ../public/assets/):
  textures/{tinggi,sedang,rendah}/<material>_{albedo,normal,roughness}.jpg
  lapak/<place>/{sign,poster1,poster2,banner,facade,accent}.jpg
  decals/*.jpg|png   (clothing, helmet, livery, atlases)
  art/{loading,intro1-4,gallery1-8}.jpg  (from files/qa-v2 + qa-v21 screenshots)

All artwork is fictional/generic Indonesian - no real brands.
Tileable-ish: value noise wraps periodically, patterns use integer repeats.
Usage: python3 generate_assets.py [--only textures|lapak|decals|art]
Env:   QS=<float> quality scale (default 1.0) to tune total size.
"""
import argparse, hashlib, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "public", "assets")
FILES = os.path.normpath(os.path.join(ROOT, "..", "..", "files"))
QS = float(os.environ.get("QS", "1.0"))
BOLD = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
if not os.path.exists(REG):
    REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

def q(base):  # scaled jpeg quality
    return max(55, min(96, int(round(base * QS))))

def save(img, path, quality=86):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith(".png"):
        img.save(path, optimize=True)
    else:
        img.convert("RGB").save(path, quality=q(quality), subsampling=1,
                                 optimize=True, progressive=True)
    return os.path.getsize(path)

# ---------------------------------------------------------------- noise utils
def vnoise(n, cells_y, cells_x, rng):
    """Periodic (tileable) value noise, n x n, values ~0..1."""
    g = rng.random((cells_y, cells_x), dtype=np.float32)
    ys = np.linspace(0, cells_y, n, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, cells_x, n, endpoint=False, dtype=np.float32)
    y0 = np.floor(ys).astype(int); x0 = np.floor(xs).astype(int)
    fy = ys - y0; fx = xs - x0
    sy = fy * fy * (3 - 2 * fy); sx = fx * fx * (3 - 2 * fx)
    y0m, y1m = y0 % cells_y, (y0 + 1) % cells_y
    x0m, x1m = x0 % cells_x, (x0 + 1) % cells_x
    top = g[np.ix_(y0m, x0m)] * (1 - sx) + g[np.ix_(y0m, x1m)] * sx
    bot = g[np.ix_(y1m, x0m)] * (1 - sx) + g[np.ix_(y1m, x1m)] * sx
    return (top * (1 - sy[:, None]) + bot * sy[:, None]).astype(np.float32)

def fbm(n, base, octaves, rng, aniso=1.0):
    out = np.zeros((n, n), np.float32); amp, tot, c = 1.0, 0.0, base
    for _ in range(octaves):
        out += amp * vnoise(n, max(1, int(c * aniso)), c, rng)
        tot += amp; amp *= 0.55; c *= 2
    return out / tot

def grids(n):
    t = np.linspace(0, 1, n, endpoint=False, dtype=np.float32)
    return np.meshgrid(t, t)  # X, Y

def mix(c1, c2, t):
    t = np.clip(t, 0, 1)[..., None].astype(np.float32)
    return (np.array(c1, np.float32) * (1 - t) + np.array(c2, np.float32) * t)

def shade(col, f):
    return np.clip(col * f[..., None], 0, 255)

def smooth(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)

def to_img(arr):
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")

def grain(img, amount, seed):
    rng = np.random.default_rng(seed)
    a = np.asarray(img).astype(np.float32)
    a += rng.normal(0, amount, a.shape[:2])[..., None]
    return to_img(a)

def normal_map(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    z = np.ones_like(dx)
    ln = np.sqrt(dx * dx + dy * dy + z * z)
    n = np.stack([-dx / ln, dy / ln, z / ln], -1)  # OpenGL-style (green up)
    return to_img((n * 0.5 + 0.5) * 255)

# ---------------------------------------------------------------- materials
# each returns (albedo float HxWx3, height float, roughness float 0..1, normal_strength)
def mat_asphalt(n, rng):
    X, Y = grids(n)
    patch = fbm(n, 4, 5, rng); fine = fbm(n, 64, 4, rng)
    speck = rng.random((n, n), dtype=np.float32)
    stones = smooth(vnoise(n, 256, 256, rng), 0.72, 0.95)
    cracksrc = fbm(n, 6, 5, rng)
    crack = 1 - smooth(np.abs(cracksrc - 0.5), 0.0, 0.018)
    oil = smooth(fbm(n, 3, 3, rng), 0.62, 0.85)
    col = mix((38, 39, 42), (74, 75, 78), patch)
    col = shade(col, 0.82 + 0.36 * fine)
    col = mix(col, (128, 126, 118), stones * 0.55)          # aggregate
    col = mix(col, (150, 148, 140), smooth(speck, 0.985, 1.0) * 0.8)
    col = mix(col, (22, 22, 26), oil * 0.65)                # oil stains
    col = mix(col, (16, 16, 18), crack * 0.6)
    col = mix(col, (96, 88, 70), smooth(fbm(n, 8, 3, rng), 0.68, 0.9) * 0.35)  # dust
    h = fine * 0.6 + stones * 0.5 - crack * 0.9 + speck * 0.15
    r = np.clip(0.93 - oil * 0.35 + (fine - 0.5) * 0.08, 0.3, 1)
    return col, h, r, 2.2

def mat_paving(n, rng):
    X, Y = grids(n)
    rows, cols = 8, 4
    row = np.floor(Y * rows).astype(int)
    off = (row % 2) * 0.5
    bx = np.floor(X * cols + off).astype(int) % cols
    fx = (X * cols + off) % 1; fy = (Y * rows) % 1
    grout = ((fx < 0.035) | (fx > 0.965) | (fy < 0.07) | (fy > 0.93)).astype(np.float32)
    table = rng.random((rows, cols), dtype=np.float32)
    per = table[row % rows, bx]
    fine = fbm(n, 48, 4, rng); speck = rng.random((n, n), dtype=np.float32)
    moss = smooth(fbm(n, 10, 4, rng), 0.6, 0.85) * grout
    col = mix((118, 104, 92), (158, 140, 120), per)
    col = mix(col, (140, 96, 78), smooth(per, 0.75, 0.95) * 0.6)   # some redder blocks
    col = shade(col, 0.8 + 0.4 * fine)
    col = mix(col, (170, 162, 148), smooth(speck, 0.98, 1.0) * 0.5)
    col = mix(col, (74, 68, 60), grout * 0.9)
    col = mix(col, (70, 96, 52), moss * 0.8)
    bevel = smooth(np.minimum(np.minimum(fx, 1 - fx) * cols,
                              np.minimum(fy, 1 - fy) * rows), 0.0, 0.06)
    h = bevel * 0.8 + fine * 0.25 - grout * 0.6
    r = np.clip(0.9 - bevel * 0.05 + (fine - 0.5) * 0.1, 0.4, 1)
    return col, h, r, 3.0

def mat_grass(n, rng):
    patch = fbm(n, 5, 5, rng)
    blades = vnoise(n, 24, 512, rng)          # vertical streaks
    blades2 = vnoise(n, 96, 384, rng)
    speck = rng.random((n, n), dtype=np.float32)
    dirt = smooth(fbm(n, 4, 4, rng), 0.66, 0.88)
    dry = smooth(fbm(n, 6, 4, rng), 0.62, 0.88)
    col = mix((34, 78, 30), (86, 140, 52), patch)
    col = shade(col, 0.72 + 0.55 * blades * 0.6 + 0.35 * blades2)
    col = mix(col, (150, 168, 74), smooth(speck, 0.97, 1.0) * 0.7)  # tips
    col = mix(col, (146, 128, 66), dry * 0.55)                      # dry patches
    col = mix(col, (96, 74, 50), dirt * 0.8)                        # bare dirt
    col = mix(col, (240, 240, 230), smooth(vnoise(n, 320, 320, rng), 0.93, 1.0) * 0.8)  # tiny flowers
    h = blades * 0.7 + blades2 * 0.4 - dirt * 0.5
    r = np.clip(0.95 + (patch - 0.5) * 0.06, 0.5, 1)
    return col, h, r, 2.6

def mat_wall(n, rng):
    X, Y = grids(n)
    plaster = fbm(n, 24, 5, rng); big = fbm(n, 3, 4, rng)
    rows = 16; fy = (Y * rows) % 1
    row = np.floor(Y * rows).astype(int)
    fx = (X * 4 + (row % 2) * 0.5) % 1
    mortar = ((fy < 0.06) | (fx < 0.02)).astype(np.float32)
    streak = vnoise(n, 6, 160, rng)
    stain = smooth(streak * fbm(n, 4, 3, rng), 0.42, 0.75)
    crack = 1 - smooth(np.abs(fbm(n, 5, 5, rng) - 0.5), 0.0, 0.012)
    speck = rng.random((n, n), dtype=np.float32)
    col = mix((196, 182, 160), (226, 214, 192), big)
    col = shade(col, 0.86 + 0.28 * plaster)
    col = mix(col, (168, 150, 128), mortar * 0.45)        # brick ghosting
    col = mix(col, (128, 116, 96), stain * 0.55)          # rain stains
    col = mix(col, (92, 104, 70), smooth(fbm(n, 9, 3, rng), 0.7, 0.92) * 0.4)  # algae
    col = mix(col, (110, 100, 88), crack * 0.38)
    col = shade(col, 0.94 + 0.12 * speck)
    h = plaster * 0.5 - mortar * 0.25 - crack * 0.6 + speck * 0.08
    r = np.clip(0.88 + (plaster - 0.5) * 0.12, 0.4, 1)
    return col, h, r, 1.8

def mat_roof(n, rng):
    X, Y = grids(n)
    rows, cols = 10, 12
    row = np.floor(Y * rows).astype(int)
    fy = (Y * rows) % 1
    fx = (X * cols + (row % 2) * 0.5) % 1
    colid = np.floor(X * cols + (row % 2) * 0.5).astype(int) % cols
    table = rng.random((rows, cols), dtype=np.float32)
    per = table[row % rows, colid]
    curve = np.sin(fx * np.pi)                       # barrel tile curve
    lip = smooth(fy, 0.82, 1.0)                      # overlap shadow
    fine = fbm(n, 40, 4, rng); speck = rng.random((n, n), dtype=np.float32)
    moss = smooth(fbm(n, 8, 4, rng), 0.64, 0.9)
    col = mix((138, 66, 44), (182, 96, 62), per)
    col = mix(col, (110, 74, 58), smooth(per, 0.8, 1.0) * 0.7)  # aged tiles
    col = shade(col, 0.62 + 0.5 * curve)
    col = shade(col, 0.8 + 0.4 * fine)
    col = shade(col, 1 - 0.45 * lip)
    col = mix(col, (76, 96, 54), moss * 0.55)
    col = shade(col, 0.92 + 0.16 * speck)
    h = curve * 0.9 + fy * 0.35 - lip * 0.5 + fine * 0.15
    r = np.clip(0.85 - moss * 0.1 + (fine - 0.5) * 0.1, 0.4, 1)
    return col, h, r, 3.2

def mat_storefloor(n, rng):
    X, Y = grids(n)
    tiles = 6
    tx = np.floor(X * tiles).astype(int); ty = np.floor(Y * tiles).astype(int)
    checker = ((tx + ty) % 2).astype(np.float32)
    fx = (X * tiles) % 1; fy = (Y * tiles) % 1
    grout = ((fx < 0.018) | (fx > 0.982) | (fy < 0.018) | (fy > 0.982)).astype(np.float32)
    vein = 1 - smooth(np.abs(fbm(n, 7, 6, rng) - 0.5), 0.0, 0.05)
    cloud = fbm(n, 12, 4, rng)
    scuff = smooth(vnoise(n, 200, 40, rng), 0.78, 0.97)
    speck = rng.random((n, n), dtype=np.float32)
    col = mix((224, 222, 214), (88, 122, 124), checker)
    col = shade(col, 0.9 + 0.18 * cloud)
    col = mix(col, (160, 162, 158), vein * (1 - checker) * 0.55)
    col = mix(col, (52, 76, 80), vein * checker * 0.5)
    col = mix(col, (120, 116, 106), grout * 0.95)
    col = shade(col, 1 - 0.18 * scuff)
    col = shade(col, 0.97 + 0.06 * speck)
    h = (1 - grout) * 0.3 + vein * 0.05 + speck * 0.03
    r = np.clip(0.32 + grout * 0.5 + scuff * 0.25 + (cloud - 0.5) * 0.1, 0.08, 1)
    return col, h, r, 1.2

def mat_vest(n, rng):
    X, Y = grids(n)
    mesh = ((np.sin(X * n * 0.9) > 0.55) & (np.sin(Y * n * 0.9) > 0.55)).astype(np.float32)
    weave = 0.5 + 0.5 * np.sin((X + Y) * n * 0.45)
    band = ((np.abs(Y - 0.30) < 0.055) | (np.abs(Y - 0.72) < 0.055)).astype(np.float32)
    band_edge = ((np.abs(np.abs(Y - 0.30) - 0.062) < 0.008) |
                 (np.abs(np.abs(Y - 0.72) - 0.062) < 0.008)).astype(np.float32)
    stitch = band_edge * (np.sin(X * 2 * np.pi * 90) > 0)
    dirt = smooth(fbm(n, 6, 4, rng), 0.62, 0.9)
    fine = fbm(n, 60, 3, rng)
    col = mix((196, 214, 32), (226, 238, 64), fine)          # hi-vis yellow-green
    col = shade(col, 0.88 + 0.16 * weave - 0.22 * mesh)
    col = mix(col, (206, 212, 216), band)                    # reflective silver
    col = shade(col, 1 - band * 0.12 * mesh + band * 0.1 * weave)
    col = mix(col, (240, 110, 24), band_edge * 0.9)          # orange piping
    col = mix(col, (60, 58, 40), stitch.astype(np.float32) * 0.8)
    col = mix(col, (110, 102, 66), dirt * 0.4)
    h = weave * 0.3 - mesh * 0.35 + band * 0.25 + band_edge * 0.3
    r = np.clip(0.78 - band * 0.45 + (fine - 0.5) * 0.1, 0.15, 1)
    return col, h, r, 1.6

def mat_tire(n, rng):
    X, Y = grids(n)
    # chevron tread: diagonal grooves mirrored at centre
    side = np.where(X < 0.5, 1.0, -1.0)
    diag = ((Y * 14 + side * np.abs(X - 0.5) * 3.2) % 1)
    groove = smooth(diag, 0.0, 0.14) * (1 - smooth(diag, 0.38, 0.52))
    centre = smooth(np.abs(X - 0.5), 0.012, 0.03)
    shoulder = smooth(np.abs(X - 0.5), 0.40, 0.48)
    sipes = (np.sin(Y * 2 * np.pi * 56 + side * X * 20) > 0.86).astype(np.float32)
    fine = fbm(n, 80, 3, rng); speck = rng.random((n, n), dtype=np.float32)
    dust = smooth(fbm(n, 8, 3, rng), 0.58, 0.88)
    col = mix((40, 40, 44), (72, 72, 78), fine)
    col = shade(col, 0.85 + 0.3 * speck)
    col = mix(col, (12, 12, 14), groove * 0.92)
    col = mix(col, (104, 88, 66), dust * groove * 0.55)      # dust in grooves
    col = shade(col, 1 - 0.25 * sipes * (1 - groove))
    col = shade(col, 0.75 + 0.25 * centre)
    h = (1 - groove) * 0.9 - sipes * 0.2 + fine * 0.15 - shoulder * 0.3
    r = np.clip(0.94 - (1 - groove) * 0.08 + (fine - 0.5) * 0.06, 0.5, 1)
    return col, h, r, 3.4

def mat_seat(n, rng):
    X, Y = grids(n)
    grain_ = fbm(n, 90, 4, rng)
    cells = vnoise(n, 220, 220, rng)
    pore = smooth(cells, 0.78, 0.97)
    d1 = np.abs(((X + Y) * 5) % 1 - 0.5); d2 = np.abs(((X - Y) * 5) % 1 - 0.5)
    seam = (1 - smooth(np.minimum(d1, d2), 0.0, 0.035))
    stitch = seam * (np.sin((X + Y) * 2 * np.pi * 160) > 0.2)
    wear = smooth(fbm(n, 4, 4, rng), 0.6, 0.9)
    crease = 1 - smooth(np.abs(fbm(n, 9, 5, rng) - 0.5), 0.0, 0.03)
    col = mix((52, 38, 34), (86, 62, 52), grain_)            # dark brown vinyl/leather
    col = shade(col, 0.82 + 0.36 * cells)
    col = mix(col, (30, 22, 20), pore * 0.6)
    col = mix(col, (118, 92, 74), wear * 0.45)               # worn sheen patches
    col = mix(col, (24, 18, 16), seam * 0.85)
    col = mix(col, (216, 196, 160), stitch.astype(np.float32) * 0.9)
    col = shade(col, 1 - 0.3 * crease)
    puff = np.sin(np.minimum(d1, d2) * np.pi)                # diamond tufting
    h = puff * 0.7 - seam * 0.7 + grain_ * 0.2 - pore * 0.2
    r = np.clip(0.62 - wear * 0.22 + (grain_ - 0.5) * 0.14, 0.2, 1)
    return col, h, r, 2.0

def mat_carpaint(n, rng):
    flake = rng.random((n, n), dtype=np.float32)
    flake2 = rng.random((n, n), dtype=np.float32)
    peel = fbm(n, 48, 4, rng)                                # orange-peel
    swirl = fbm(n, 10, 5, rng)
    col = mix((24, 96, 124), (38, 140, 172), peel)            # teal-blue metallic
    col = shade(col, 0.9 + 0.2 * swirl)
    col = mix(col, (210, 230, 240), smooth(flake, 0.972, 1.0) * 0.9)   # silver flake
    col = mix(col, (120, 200, 230), smooth(flake2, 0.982, 1.0) * 0.8)   # blue flake
    col = mix(col, (8, 40, 56), smooth(flake, 0.0, 0.012) * 0.7)
    h = peel * 0.35 + smooth(flake, 0.985, 1.0) * 0.2
    r = np.clip(0.16 + (peel - 0.5) * 0.1 + (swirl - 0.5) * 0.08, 0.05, 0.6)
    return col, h, r, 0.7

MATERIALS = {
    "asphalt": mat_asphalt, "paving": mat_paving, "grass": mat_grass,
    "wall": mat_wall, "roof": mat_roof, "storefloor": mat_storefloor,
    "vest": mat_vest, "tire": mat_tire, "seat": mat_seat, "carpaint": mat_carpaint,
}
TIERS = {  # tier: (albedo_size, map_size, albedo_q, map_q)
    "tinggi": (2048, 1024, 87, 84),
    "sedang": (1024, 512, 85, 82),
    "rendah": (512, 256, 83, 80),
}

def gen_textures():
    total = 0
    for i, (name, fn) in enumerate(MATERIALS.items()):
        rng = np.random.default_rng(1000 + i * 77)
        albedo, height, rough, strength = fn(2048, rng)
        alb_img = to_img(albedo)
        h_img = Image.fromarray(height.astype(np.float32), mode="F")
        r_img = Image.fromarray((rough * 255).astype(np.float32), mode="F")
        for tier, (asz, msz, aq, mq) in TIERS.items():
            d = os.path.join(ASSETS, "textures", tier)
            total += save(alb_img.resize((asz, asz), Image.LANCZOS),
                          os.path.join(d, f"{name}_albedo.jpg"), aq)
            h_small = np.asarray(h_img.resize((msz, msz), Image.BILINEAR))
            total += save(normal_map(h_small, strength * (msz / 1024) ** 0.5),
                          os.path.join(d, f"{name}_normal.jpg"), mq)
            r_small = np.asarray(r_img.resize((msz, msz), Image.BILINEAR))
            total += save(to_img(np.stack([r_small] * 3, -1)),
                          os.path.join(d, f"{name}_roughness.jpg"), mq)
        print(f"  texture {name} done")
    return total

# ---------------------------------------------------------------- drawing utils
def font(size, bold=True):
    return ImageFont.truetype(BOLD if bold else REG, size)

def fit_font(draw, text, max_w, start, bold=True):
    s = start
    while s > 10:
        f = font(s, bold)
        if draw.textlength(text, font=f) <= max_w:
            return f
        s -= 4
    return font(10, bold)

def text_c(draw, cx, y, text, f, fill, stroke=0, stroke_fill=(0, 0, 0)):
    draw.text((cx, y), text, font=f, fill=fill, anchor="ma",
              stroke_width=stroke, stroke_fill=stroke_fill)

def vgrad(w, h, top, bottom):
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    arr = np.array(top, np.float32) * (1 - t) + np.array(bottom, np.float32) * t
    return to_img(np.repeat(arr, w, axis=1))

def texture_overlay(img, seed, amount=7, blotch=0.10):
    """Add grain + soft blotches so flat artwork reads as printed material."""
    rng = np.random.default_rng(seed)
    a = np.asarray(img).astype(np.float32)
    h, w = a.shape[:2]
    small = rng.random((max(2, h // 64), max(2, w // 64)), dtype=np.float32)
    blot = np.asarray(Image.fromarray((small * 255).astype(np.uint8))
                      .resize((w, h), Image.BICUBIC)).astype(np.float32) / 255
    a *= (1 - blotch + 2 * blotch * blot)[..., None]
    a += rng.normal(0, amount, (h, w))[..., None]
    return to_img(a)

def icon(draw, kind, cx, cy, s, c1, c2):
    """Simple generic product/place icons. s = half-size."""
    if kind == "bottle":
        draw.rounded_rectangle([cx - .32*s, cy - .2*s, cx + .32*s, cy + s], .18*s, fill=c1)
        draw.rectangle([cx - .14*s, cy - .75*s, cx + .14*s, cy - .2*s], fill=c1)
        draw.rectangle([cx - .18*s, cy - s, cx + .18*s, cy - .72*s], fill=c2)
        draw.rectangle([cx - .32*s, cy + .15*s, cx + .32*s, cy + .6*s], fill=c2)
    elif kind == "cup":
        draw.polygon([(cx - .55*s, cy - .5*s), (cx + .55*s, cy - .5*s),
                      (cx + .4*s, cy + s), (cx - .4*s, cy + s)], fill=c1)
        draw.rectangle([cx - .6*s, cy - .72*s, cx + .6*s, cy - .48*s], fill=c2)
        draw.line([cx + .1*s, cy - .7*s, cx + .45*s, cy - 1.25*s], fill=c2, width=max(3, int(.12*s)))
        draw.ellipse([cx - .3*s, cy - .05*s, cx + .3*s, cy + .55*s], fill=c2)
    elif kind == "fruit":
        for dx, dy, c in [(-.45, .35, c1), (.45, .35, c2), (0, -.25, c1)]:
            draw.ellipse([cx + dx*s - .5*s, cy + dy*s - .5*s, cx + dx*s + .5*s, cy + dy*s + .5*s], fill=c)
            draw.ellipse([cx + dx*s - .3*s, cy + dy*s - .38*s, cx + dx*s - .02*s, cy + dy*s - .12*s],
                         fill=(255, 255, 255))
        draw.polygon([(cx, cy - .8*s), (cx + .55*s, cy - 1.1*s), (cx + .3*s, cy - .55*s)], fill=(60, 140, 60))
    elif kind == "bag":
        draw.polygon([(cx - .6*s, cy - .3*s), (cx + .6*s, cy - .3*s),
                      (cx + .5*s, cy + s), (cx - .5*s, cy + s)], fill=c1)
        draw.arc([cx - .35*s, cy - .95*s, cx + .35*s, cy - .1*s], 180, 360, fill=c2, width=max(3, int(.12*s)))
        draw.rectangle([cx - .6*s, cy + .25*s, cx + .6*s, cy + .55*s], fill=c2)
    elif kind == "book":
        draw.rounded_rectangle([cx - .7*s, cy - .9*s, cx + .7*s, cy + .9*s], .1*s, fill=c1)
        draw.rectangle([cx - .7*s, cy - .9*s, cx - .45*s, cy + .9*s], fill=c2)
        for i in range(3):
            y = cy - .45*s + i * .38*s
            draw.line([cx - .25*s, y, cx + .45*s, y], fill=(255, 255, 255), width=max(3, int(.09*s)))
    elif kind == "dome":
        draw.pieslice([cx - .85*s, cy - .75*s, cx + .85*s, cy + .95*s], 180, 360, fill=c1)
        draw.rectangle([cx - .95*s, cy + .08*s, cx + .95*s, cy + .95*s], fill=c2)
        draw.line([cx, cy - .75*s, cx, cy - 1.2*s], fill=c1, width=max(3, int(.1*s)))
        draw.ellipse([cx - .14*s, cy - 1.38*s, cx + .14*s, cy - 1.1*s], fill=c2)
        for dx in (-.55, 0, .55):
            draw.rounded_rectangle([cx + dx*s - .14*s, cy + .3*s, cx + dx*s + .14*s, cy + .95*s], .14*s, fill=c1)
    elif kind == "bowl":
        draw.pieslice([cx - .95*s, cy - .55*s, cx + .95*s, cy + 1.05*s], 0, 180, fill=c1)
        draw.ellipse([cx - .95*s, cy - .62*s, cx + .95*s, cy - .1*s], fill=c2)
        for dx in (-.4, 0, .4):
            draw.arc([cx + dx*s - .22*s, cy - 1.25*s, cx + dx*s + .22*s, cy - .55*s],
                     270, 90, fill=c2, width=max(3, int(.09*s)))
    elif kind == "veg":
        for dx, c in [(-.5, c1), (0, c2), (.5, c1)]:
            draw.ellipse([cx + dx*s - .32*s, cy - .1*s, cx + dx*s + .32*s, cy + s], fill=c)
            for a in (-25, 0, 25):
                draw.line([cx + dx*s, cy - .05*s,
                           cx + dx*s + math.sin(math.radians(a)) * .55*s, cy - .85*s],
                          fill=(60, 140, 60), width=max(3, int(.1*s)))
    elif kind == "helmet":
        draw.pieslice([cx - .95*s, cy - .85*s, cx + .95*s, cy + .85*s], 180, 360, fill=c1)
        draw.rectangle([cx - .95*s, cy - .02*s, cx + .95*s, cy + .22*s], fill=c2)
        draw.rounded_rectangle([cx - .2*s, cy - .95*s, cx + .2*s, cy - .1*s], .15*s, fill=c2)
    else:  # star badge
        pts = []
        for i in range(16):
            r = s if i % 2 == 0 else s * .55
            a = i * math.pi / 8 - math.pi / 2
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        draw.polygon(pts, fill=c1)

# ---------------------------------------------------------------- lapak
LAPAK = {
    "martbiru": dict(name="MART BIRU SEGAR", tag="Belanja Hemat, Dekat Rumah",
        main=(16, 92, 178), dark=(8, 48, 102), accent=(255, 196, 0), light=(232, 244, 255),
        kind="store", icon="bag",
        poster1=("PROMO HEMAT", [("Beras 5 kg", "Rp58.500", "bag"), ("Minyak 2 L", "Rp34.900", "bottle"),
                                 ("Gula 1 kg", "Rp16.500", "bag")]),
        poster2=("SEGAR SETIAP HARI", [("Susu Kotak", "Rp6.900", "bottle"), ("Roti Tawar", "Rp13.500", "bag"),
                                       ("Buah Potong", "Rp9.900", "fruit")]),
        banner="BUKA 24 JAM  •  PARKIR GRATIS  •  BISA QRIS",
        accent_kind="floor"),
    "martmerah": dict(name="MART MERAH JAYA", tag="Murah Meriah Setiap Hari",
        main=(196, 30, 42), dark=(122, 14, 26), accent=(255, 214, 64), light=(255, 240, 236),
        kind="store", icon="bag",
        poster1=("DISKON AKHIR PEKAN", [("Kopi Sachet", "Rp9.900", "cup"), ("Mie Instan", "Rp2.900", "bowl"),
                                        ("Sabun Cuci", "Rp18.900", "bottle")]),
        poster2=("BELI 2 GRATIS 1", [("Teh Botol", "Rp5.500", "bottle"), ("Biskuit Kaleng", "Rp24.900", "bag"),
                                     ("Susu Kental", "Rp11.900", "bottle")]),
        banner="PROMO TIAP HARI  •  ANTRI TERTIB  •  PARKIR LUAS",
        accent_kind="floor"),
    "warkop": dict(name="WARKOP SEDUH MALAM", tag="Kopi, Mie, dan Cerita",
        main=(112, 62, 30), dark=(64, 34, 16), accent=(255, 176, 66), light=(252, 240, 222),
        kind="stall", icon="cup",
        poster1=("MENU ANDALAN", [("Kopi Tubruk", "Rp5.000", "cup"), ("Mie Goreng Telur", "Rp12.000", "bowl"),
                                  ("Es Teh Manis", "Rp4.000", "cup")]),
        poster2=("CAMILAN MALAM", [("Gorengan", "Rp1.000", "fruit"), ("Roti Bakar", "Rp8.000", "bag"),
                                   ("Susu Jahe", "Rp7.000", "cup")]),
        banner="BUKA SAMPAI LARUT  •  WI-FI GRATIS  •  NONGKRONG SANTAI",
        accent_kind="wall"),
    "pasar": dict(name="PASAR PAGI RAKYAT", tag="Segar dari Petani Lokal",
        main=(28, 128, 72), dark=(14, 76, 42), accent=(255, 170, 40), light=(238, 248, 238),
        kind="market", icon="veg",
        poster1=("SAYUR SEGAR", [("Cabai Rawit", "Rp38.000/kg", "veg"), ("Tomat Merah", "Rp14.000/kg", "fruit"),
                                 ("Kangkung", "Rp3.000/ikat", "veg")]),
        poster2=("BUAH MUSIMAN", [("Mangga Manis", "Rp22.000/kg", "fruit"), ("Pisang Raja", "Rp18.000/sisir", "fruit"),
                                  ("Jeruk Peras", "Rp16.000/kg", "fruit")]),
        banner="BUKA JAM 04.00  •  TAWAR SEWAJARNYA  •  JAGA KEBERSIHAN",
        accent_kind="floor"),
    "kampus": dict(name="KAMPUS NUSANTARA", tag="Belajar, Berkarya, Berdampak",
        main=(24, 64, 128), dark=(12, 34, 76), accent=(240, 180, 60), light=(236, 242, 252),
        kind="campus", icon="book",
        poster1=("PENERIMAAN MAHASISWA", [("Gelombang 1", "Daftar Sekarang", "book"),
                                          ("Beasiswa Prestasi", "Kuota Terbatas", "star"),
                                          ("Kelas Karyawan", "Malam & Akhir Pekan", "book")]),
        poster2=("KEGIATAN KAMPUS", [("Seminar Karier", "Aula Utama", "star"),
                                     ("Lomba Robotik", "Fakultas Teknik", "star"),
                                     ("Pentas Seni", "Lapangan Kampus", "star")]),
        banner="AREA KAMPUS  •  PARKIR MAHASISWA  •  TUNJUKKAN KTM",
        accent_kind="wall"),
    "masjid": dict(name="MASJID AL-IKHLAS", tag="Tenang, Bersih, dan Terbuka untuk Semua",
        main=(18, 110, 96), dark=(8, 64, 56), accent=(232, 196, 96), light=(240, 248, 244),
        kind="mosque", icon="dome",
        poster1=("JADWAL KAJIAN", [("Kajian Subuh", "Setiap Ahad", "book"),
                                   ("Tahsin Al-Qur'an", "Selasa & Kamis", "book"),
                                   ("Kajian Keluarga", "Jumat Malam", "star")]),
        poster2=("LAYANAN JAMAAH", [("Tempat Wudu", "Sisi Kanan", "dome"),
                                    ("Perpustakaan Mini", "Lantai Dua", "book"),
                                    ("Kotak Infaq", "Dekat Pintu Utama", "bag")]),
        banner="MOHON MATIKAN MESIN  •  PARKIR RAPI  •  JAGA KETENANGAN",
        accent_kind="wall"),
}

def lapak_sign(key, d):
    W, H = 2048, 512
    img = vgrad(W, H, d["main"], d["dark"]); dr = ImageDraw.Draw(img)
    for i in range(9):  # diagonal sheen stripes
        x = i * 280 - 200
        dr.polygon([(x, H), (x + 130, H), (x + 330, 0), (x + 200, 0)],
                   fill=tuple(min(255, c + 22) for c in d["main"]))
    dr.rectangle([0, H - 26, W, H], fill=d["accent"])
    dr.ellipse([70, 76, 430, 436], fill=d["light"])
    dr.ellipse([70, 76, 430, 436], outline=d["accent"], width=14)
    icon(dr, d["icon"], 250, 262, 118, d["main"], d["accent"])
    f = fit_font(dr, d["name"], 1420, 168)
    dr.text((500, 118), d["name"], font=f, fill=(255, 255, 255),
            stroke_width=3, stroke_fill=d["dark"])
    dr.text((506, 316), d["tag"], font=fit_font(dr, d["tag"], 1400, 72, bold=False),
            fill=d["accent"])
    return texture_overlay(img, hash(key) % 9999, 6, 0.06)

def lapak_poster(key, d, spec, seed):
    W, H = 1024, 1536
    title, items = spec
    img = vgrad(W, H, d["light"], tuple(max(0, c - 34) for c in d["light"]))
    dr = ImageDraw.Draw(img)
    dr.rectangle([0, 0, W, 250], fill=d["main"])
    dr.rectangle([0, 250, W, 276], fill=d["accent"])
    for cx in (90, W - 90):
        icon(dr, "star", cx, 125, 52, d["accent"], d["accent"])
    text_c(dr, W // 2, 62, title, fit_font(dr, title, 760, 92), (255, 255, 255),
           stroke=2, stroke_fill=d["dark"])
    text_c(dr, W // 2, 168, d["name"], fit_font(dr, d["name"], 700, 44), d["accent"])
    y = 330
    for i, (nm, price, ic) in enumerate(items):
        dr.rounded_rectangle([56, y, W - 56, y + 330], 36, fill=(255, 255, 255),
                             outline=d["main"], width=5)
        dr.ellipse([96, y + 55, 316, y + 275], fill=d["light"], outline=d["accent"], width=6)
        icon(dr, ic, 206, y + 168, 78, d["main"], d["accent"])
        dr.text((356, y + 62), nm, font=fit_font(dr, nm, 560, 58), fill=d["dark"])
        dr.rounded_rectangle([356, y + 150, 356 + dr.textlength(price, font=font(64)) + 56,
                              y + 248], 24, fill=d["accent"])
        dr.text((384, y + 164), price, font=font(64), fill=d["dark"])
        y += 368
    dr.rectangle([0, H - 92, W, H], fill=d["dark"])
    text_c(dr, W // 2, H - 76, "Harga dapat berubah sewaktu-waktu",
           font(36, bold=False), (255, 255, 255))
    return texture_overlay(img, seed, 7, 0.07)

def lapak_banner(key, d):
    W, H = 2048, 512
    img = vgrad(W, H, d["accent"], tuple(max(0, c - 46) for c in d["accent"]))
    dr = ImageDraw.Draw(img)
    for x in range(0, W, 128):  # scalloped top/bottom trim
        dr.ellipse([x - 64, -70, x + 64, 58], fill=d["main"])
        dr.ellipse([x - 64, H - 58, x + 64, H + 70], fill=d["main"])
    text_c(dr, W // 2, 108, d["name"], fit_font(dr, d["name"], 1700, 118), d["dark"])
    text_c(dr, W // 2, 268, d["banner"], fit_font(dr, d["banner"], 1840, 74), d["main"],
           stroke=1, stroke_fill=(255, 255, 255))
    for cx in (120, W - 120):
        icon(dr, d["icon"], cx, 256, 72, d["main"], d["dark"])
    return texture_overlay(img, hash(key + "b") % 9999, 8, 0.08)

def lapak_facade(key, d):
    W, H = 2048, 1024
    sky = vgrad(W, H, (168, 206, 232), (226, 238, 246))
    img = sky; dr = ImageDraw.Draw(img)
    rng = np.random.default_rng(abs(hash(key)) % 10000)
    for _ in range(14):  # clouds
        cx, cy, s = rng.integers(0, W), rng.integers(30, 300), rng.integers(60, 170)
        dr.ellipse([cx - s, cy - s // 3, cx + s, cy + s // 3], fill=(246, 250, 252))
    ground_y = 880
    dr.rectangle([0, ground_y, W, H], fill=(128, 124, 116))
    for x in range(0, W, 170):
        dr.line([x, ground_y, x - 60, H], fill=(104, 100, 94), width=5)
    kind = d["kind"]
    if kind == "mosque":
        dr.rectangle([420, 470, 1628, ground_y], fill=d["light"])
        dr.rectangle([420, 470, 1628, 520], fill=d["main"])
        dr.pieslice([724, 130, 1324, 560], 180, 360, fill=d["main"])
        dr.line([1024, 130, 1024, 60], fill=d["accent"], width=10)
        dr.ellipse([994, 22, 1054, 82], fill=d["accent"])
        for mx in (300, 1748):  # minarets
            dr.rectangle([mx - 52, 300, mx + 52, ground_y], fill=d["light"])
            dr.polygon([(mx - 78, 300), (mx + 78, 300), (mx, 150)], fill=d["main"])
            dr.rounded_rectangle([mx - 26, 380, mx + 26, 520], 26, fill=d["dark"])
        for i in range(5):
            x = 560 + i * 232
            dr.rounded_rectangle([x, 600, x + 130, ground_y], 65, fill=d["dark"])
            dr.rounded_rectangle([x + 14, 614, x + 116, ground_y], 52, fill=(70, 130, 128))
    elif kind == "campus":
        dr.rectangle([260, 300, 1788, ground_y], fill=d["light"])
        dr.polygon([(200, 300), (1848, 300), (1024, 130)], fill=d["dark"])
        dr.rectangle([260, 300, 1788, 356], fill=d["main"])
        for i in range(8):  # columns
            x = 340 + i * 196
            dr.rectangle([x, 356, x + 54, ground_y], fill=(255, 255, 255))
            dr.rectangle([x - 8, 356, x + 62, 392], fill=d["accent"])
        for r_ in range(2):
            for i in range(7):
                x = 430 + i * 196; y = 430 + r_ * 210
                dr.rectangle([x, y, x + 110, y + 150], fill=(96, 140, 180), outline=d["dark"], width=5)
        dr.rectangle([924, 640, 1124, ground_y], fill=d["dark"])
    elif kind == "market":
        dr.rectangle([120, 420, 1928, ground_y], fill=(238, 228, 208))
        for i in range(4):  # stall awnings + crates
            x = 170 + i * 450
            for s_ in range(6):
                c = d["main"] if s_ % 2 == 0 else (255, 255, 255)
                dr.polygon([(x + s_ * 68, 420), (x + (s_ + 1) * 68, 420),
                            (x + (s_ + 1) * 68 + 26, 540), (x + s_ * 68 + 26, 540)], fill=c)
            dr.rectangle([x + 10, 560, x + 400, ground_y], fill=(70, 56, 44))
            for cx_ in range(4):
                for cy_ in range(2):
                    cc = [(216, 84, 48), (240, 170, 40), (84, 160, 72), (200, 60, 90)][(cx_ + i) % 4]
                    dr.ellipse([x + 36 + cx_ * 92, 600 + cy_ * 110,
                                x + 116 + cx_ * 92, 680 + cy_ * 110], fill=cc)
        dr.rectangle([120, 330, 1928, 420], fill=d["main"])
        text_c(dr, W // 2, 348, d["name"], fit_font(dr, d["name"], 1500, 72), (255, 255, 255))
    else:  # store / stall storefront
        dr.rectangle([220, 330, 1828, ground_y], fill=d["light"])
        dr.rectangle([220, 330, 1828, 470], fill=d["main"])
        text_c(dr, W // 2, 362, d["name"], fit_font(dr, d["name"], 1450, 96), (255, 255, 255),
               stroke=2, stroke_fill=d["dark"])
        for i in range(10):  # awning stripes
            x = 220 + i * 161
            c = d["accent"] if i % 2 == 0 else (255, 255, 255)
            dr.polygon([(x, 470), (x + 161, 470), (x + 186, 560), (x + 25, 560)], fill=c)
        for i in range(3):  # glass windows with shelves
            x = 300 + i * 430
            dr.rectangle([x, 590, x + 360, 850], fill=(150, 196, 214), outline=d["dark"], width=7)
            for sh in range(3):
                y = 650 + sh * 72
                dr.line([x + 14, y + 44, x + 346, y + 44], fill=(240, 240, 240), width=7)
                for b in range(6):
                    bc = [(216, 84, 48), (52, 130, 200), (240, 180, 40), (84, 170, 90)][(b + sh + i) % 4]
                    dr.rounded_rectangle([x + 30 + b * 54, y, x + 66 + b * 54, y + 44], 6, fill=bc)
            dr.polygon([(x + 40, 850), (x + 180, 590), (x + 260, 590), (x + 120, 850)],
                       fill=(205, 230, 242))
        dr.rectangle([1620, 590, 1780, ground_y], fill=d["dark"])  # door
        dr.rectangle([1636, 610, 1764, 790], fill=(150, 196, 214))
    return texture_overlay(img, abs(hash(key + "f")) % 9999, 6, 0.05)

def lapak_accent(key, d):
    n = 1024
    rng = np.random.default_rng(abs(hash(key + "a")) % 10000)
    if d["accent_kind"] == "floor":
        X, Y = grids(n)
        tx = np.floor(X * 8).astype(int); ty = np.floor(Y * 8).astype(int)
        fx, fy = (X * 8) % 1, (Y * 8) % 1
        grout = ((fx < 0.03) | (fy < 0.03)).astype(np.float32)
        diamond = (np.abs(fx - .5) + np.abs(fy - .5) < 0.24).astype(np.float32)
        per = rng.random((8, 8), dtype=np.float32)[ty, tx]
        col = mix(d["light"], tuple(min(255, c + 26) for c in d["main"]), 0.16 + 0.2 * per)
        col = mix(col, d["main"], diamond * 0.85)
        col = mix(col, d["accent"], (np.abs(fx - .5) + np.abs(fy - .5) < 0.09).astype(np.float32))
        col = shade(col, 0.9 + 0.2 * fbm(n, 40, 3, rng))
        col = mix(col, (110, 106, 98), grout * 0.9)
        return texture_overlay(to_img(col), 5, 5, 0.04)
    # wall accent: painted brick + geometric band in theme colours
    X, Y = grids(n)
    rows = 12; row = np.floor(Y * rows).astype(int)
    fx = (X * 3 + (row % 2) * 0.5) % 1; fy = (Y * rows) % 1
    mortar = ((fy < 0.09) | (fx < 0.025)).astype(np.float32)
    per = rng.random((rows, 3), dtype=np.float32)[row % rows,
          np.floor(X * 3 + (row % 2) * 0.5).astype(int) % 3]
    band = ((Y > 0.42) & (Y < 0.58)).astype(np.float32)
    tri = (np.abs((X * 8) % 1 - 0.5) < (Y - 0.42) / 0.16 * 0.5).astype(np.float32) * band
    col = mix(d["light"], d["main"], 0.22 + 0.3 * per)
    col = shade(col, 0.86 + 0.28 * fbm(n, 36, 4, rng))
    col = mix(col, (236, 230, 218), mortar * 0.9)
    col = mix(col, d["main"], band)
    col = mix(col, d["accent"], tri)
    return texture_overlay(to_img(col), 6, 6, 0.05)

def gen_lapak():
    total = 0
    for key, d in LAPAK.items():
        out = os.path.join(ASSETS, "lapak", key)
        total += save(lapak_sign(key, d), os.path.join(out, "sign.jpg"), 85)
        total += save(lapak_poster(key, d, d["poster1"], 11), os.path.join(out, "poster1.jpg"), 85)
        total += save(lapak_poster(key, d, d["poster2"], 23), os.path.join(out, "poster2.jpg"), 85)
        total += save(lapak_banner(key, d), os.path.join(out, "banner.jpg"), 85)
        total += save(lapak_facade(key, d), os.path.join(out, "facade.jpg"), 85)
        total += save(lapak_accent(key, d), os.path.join(out, "accent.jpg"), 85)
        print(f"  lapak {key} done")
    return total

# ---------------------------------------------------------------- decals
def weave_shade(col, n, strength=0.10):
    X, Y = grids(n)
    w = 0.5 + 0.5 * np.sin(X * n * 1.4) * np.sin(Y * n * 1.4)
    return shade(col, 1 - strength + 2 * strength * w)

def decal_batik(n, base, motif, accent, seed, style):
    rng = np.random.default_rng(seed)
    X, Y = grids(n)
    col = mix(base, tuple(min(255, c + 34) for c in base), fbm(n, 6, 4, rng))
    if style == "kawung":  # overlapping petal circles
        for cy in range(-1, 5):
            for cx in range(-1, 5):
                d = np.sqrt((X - cx / 4) ** 2 + (Y - cy / 4) ** 2)
                ring = smooth(np.abs(d - 0.085), 0.012, 0.0)
                dot = smooth(d, 0.028, 0.012)
                col = mix(col, motif, ring * 0.9)
                col = mix(col, accent, dot)
        d2 = np.sqrt(((X * 4 + .5) % 1 - .5) ** 2 + ((Y * 4 + .5) % 1 - .5) ** 2) / 4
        col = mix(col, accent, smooth(d2, 0.02, 0.008) * 0.9)
    else:  # parang diagonal waves
        wave = np.sin((X * 1.6 + Y) * 2 * np.pi * 5 + 1.6 * np.sin(Y * 2 * np.pi * 5))
        band = smooth(wave, 0.25, 0.75)
        col = mix(col, motif, band * 0.85)
        dots = smooth(np.sqrt(((X * 10) % 1 - .5) ** 2 + ((Y * 10) % 1 - .5) ** 2), 0.16, 0.08)
        col = mix(col, accent, dots * band * 0.9)
        col = mix(col, accent, smooth(np.abs(wave), 0.06, 0.0) * 0.7)
    col = shade(col, 0.92 + 0.16 * fbm(n, 90, 2, rng))  # wax crackle-ish
    return to_img(weave_shade(col, n, 0.06))

def decal_stripes(n, colors, widths, seed, horizontal=False):
    rng = np.random.default_rng(seed)
    X, Y = grids(n)
    t = (Y if horizontal else X)
    edges = np.cumsum([0] + widths); edges = edges / edges[-1]
    idx = np.clip(np.searchsorted(edges, t % 1) - 1, 0, len(colors) - 1)
    col = np.array(colors, np.float32)[idx]
    col = shade(col, 0.9 + 0.2 * fbm(n, 30, 3, rng))
    return to_img(weave_shade(col, n, 0.09))

def decal_floral(n, base, petal, centre, leaf, seed):
    img = Image.new("RGB", (n, n), base); dr = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(seed)
    for _ in range(46):  # leaves
        cx, cy, s, a = rng.integers(0, n), rng.integers(0, n), rng.integers(36, 84), rng.uniform(0, 6.28)
        pts = [(cx + s * math.cos(a), cy + s * math.sin(a)),
               (cx + s * .4 * math.cos(a + 1.2), cy + s * .4 * math.sin(a + 1.2)),
               (cx - s * .7 * math.cos(a), cy - s * .7 * math.sin(a)),
               (cx + s * .4 * math.cos(a - 1.2), cy + s * .4 * math.sin(a - 1.2))]
        dr.polygon(pts, fill=leaf + (210,))
    for _ in range(30):  # flowers, wrapped for tiling
        cx, cy, s = rng.integers(0, n), rng.integers(0, n), rng.integers(30, 66)
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                for k in range(6):
                    a = k * math.pi / 3 + rng.uniform(0, .4)
                    px, py = cx + ox + s * .62 * math.cos(a), cy + oy + s * .62 * math.sin(a)
                    dr.ellipse([px - s * .42, py - s * .42, px + s * .42, py + s * .42],
                               fill=petal + (235,))
                dr.ellipse([cx + ox - s * .3, cy + oy - s * .3, cx + ox + s * .3, cy + oy + s * .3],
                           fill=centre + (255,))
    return texture_overlay(img, seed, 5, 0.05)

def decal_plaid(n, base, c1, c2, seed):
    X, Y = grids(n)
    col = np.ones((n, n, 3), np.float32) * np.array(base, np.float32)
    vx = ((X * 4) % 1 < 0.42).astype(np.float32); vy = ((Y * 4) % 1 < 0.42).astype(np.float32)
    col = mix(col, c1, vx * 0.55); col = mix(col, c1, vy * 0.55)
    lx = (np.abs((X * 4) % 1 - 0.21) < 0.02).astype(np.float32)
    ly = (np.abs((Y * 4) % 1 - 0.21) < 0.02).astype(np.float32)
    col = mix(col, c2, np.maximum(lx, ly) * 0.9)
    return to_img(weave_shade(col, n, 0.08))

def decal_polka(n, base, dot, seed):
    X, Y = grids(n)
    row = np.floor(Y * 6).astype(int)
    fx = (X * 6 + (row % 2) * 0.5) % 1 - 0.5; fy = (Y * 6) % 1 - 0.5
    d = np.sqrt(fx ** 2 + fy ** 2)
    col = mix(base, tuple(max(0, c - 26) for c in base), fbm(n, 8, 3, np.random.default_rng(seed)))
    col = mix(col, dot, smooth(d, 0.20, 0.17))
    col = mix(col, base, smooth(d, 0.07, 0.05) * 0.85)
    return to_img(weave_shade(col, n, 0.07))

def decal_weave(n, base, seed):
    rng = np.random.default_rng(seed)
    col = mix(base, tuple(min(255, c + 30) for c in base), fbm(n, 10, 4, rng))
    col = shade(col, 0.94 + 0.12 * rng.random((n, n), dtype=np.float32))
    return to_img(weave_shade(col, n, 0.13))

def decal_helmet(n, base, stripe, accent, text, seed):
    img = vgrad(n, n, tuple(min(255, c + 36) for c in base), base)
    dr = ImageDraw.Draw(img)
    dr.polygon([(0, n * .78), (n, n * .30), (n, n * .52), (0, n)], fill=stripe)
    dr.polygon([(0, n * .70), (n, n * .22), (n, n * .30), (0, n * .78)], fill=accent)
    for i in range(5):  # speed lines
        y = n * (0.12 + i * 0.07)
        dr.line([n * .06, y + n * .1, n * (.34 + i * .05), y], fill=accent, width=int(n * .018))
    icon(dr, "star", n * .78, n * .24, n * .11, accent, accent)
    dr.text((n * .08, n * .82), text, font=font(int(n * .085)), fill=(255, 255, 255),
            stroke_width=3, stroke_fill=base)
    return texture_overlay(img, seed, 5, 0.05)

def decal_livery(w, h, base, c1, c2, text, seed):
    img = vgrad(w, h, tuple(min(255, c + 30) for c in base), base)
    dr = ImageDraw.Draw(img)
    dr.polygon([(0, h), (w * .55, h * .34), (w, h * .34), (w, h)], fill=c1)
    dr.polygon([(0, h), (w * .55, h * .52), (w, h * .52), (w, h)], fill=c2)
    for i in range(4):
        x = w * (0.62 + i * 0.09)
        dr.polygon([(x, h), (x + w * .045, h * .55), (x + w * .09, h)], fill=base)
    dr.text((w * .05, h * .08), text, font=fit_font(dr, text, w * .6, int(h * .30)),
            fill=(255, 255, 255), stroke_width=3, stroke_fill=base)
    icon(dr, "star", w * .9, h * .24, h * .16, c2, c2)
    return texture_overlay(img, seed, 5, 0.05)

def decal_face_atlas(n=1024):
    img = Image.new("RGB", (n, n), (238, 230, 220)); dr = ImageDraw.Draw(img)
    skins = [(244, 200, 160), (226, 172, 128), (196, 138, 96), (160, 104, 70)]
    hairs = [(30, 24, 20), (52, 36, 24), (90, 90, 96), (24, 24, 28)]
    cell = n // 4
    for r in range(4):
        for c in range(4):
            cx, cy = c * cell + cell // 2, r * cell + cell // 2
            skin, hair = skins[(r + c) % 4], hairs[(r * 2 + c) % 4]
            dr.ellipse([cx - 74, cy - 92, cx + 74, cy + 92], fill=skin)
            style = (r * 4 + c) % 4
            if style == 0:      # short hair
                dr.pieslice([cx - 78, cy - 104, cx + 78, cy + 40], 180, 360, fill=hair)
            elif style == 1:    # cap
                dr.pieslice([cx - 80, cy - 100, cx + 80, cy + 30], 180, 360, fill=(196, 40, 48))
                dr.ellipse([cx - 96, cy - 44, cx + 96, cy - 8], fill=(150, 28, 36))
            elif style == 2:    # hijab
                dr.ellipse([cx - 92, cy - 108, cx + 92, cy + 118], outline=(64, 110, 160), width=30)
            else:               # bun
                dr.pieslice([cx - 78, cy - 104, cx + 78, cy + 36], 180, 360, fill=hair)
                dr.ellipse([cx - 30, cy - 142, cx + 30, cy - 86], fill=hair)
            for ex in (-32, 32):  # eyes + brows
                dr.ellipse([cx + ex - 9, cy - 14, cx + ex + 9, cy + 8], fill=(28, 22, 20))
                dr.line([cx + ex - 16, cy - 30, cx + ex + 16, cy - 34], fill=hair, width=6)
            dr.line([cx, cy + 6, cx - 5, cy + 30], fill=tuple(max(0, s - 46) for s in skin), width=5)
            smile = (r + c) % 3
            if smile == 0:
                dr.arc([cx - 30, cy + 26, cx + 30, cy + 72], 15, 165, fill=(150, 70, 60), width=7)
            elif smile == 1:
                dr.line([cx - 24, cy + 52, cx + 24, cy + 52], fill=(150, 70, 60), width=7)
            else:
                dr.pieslice([cx - 26, cy + 30, cx + 26, cy + 76], 0, 180, fill=(140, 62, 54))
            if (r * 4 + c) % 5 == 2:  # glasses
                for ex in (-32, 32):
                    dr.rounded_rectangle([cx + ex - 30, cy - 26, cx + ex + 30, cy + 20], 12,
                                         outline=(36, 36, 40), width=6)
                dr.line([cx - 2, cy - 8, cx + 2, cy - 8], fill=(36, 36, 40), width=6)
            if (r * 4 + c) % 6 == 3:  # moustache
                dr.pieslice([cx - 36, cy + 22, cx + 36, cy + 58], 0, 180, fill=hair)
    return texture_overlay(img, 42, 4, 0.03)

def decal_accessory_atlas(n=1024):
    img = Image.new("RGB", (n, n), (246, 244, 240)); dr = ImageDraw.Draw(img)
    cell = n // 4
    kinds = ["helmet", "cup", "bag", "book", "star", "bottle", "bowl", "fruit",
             "dome", "veg", "helmet", "bag", "cup", "star", "book", "bottle"]
    palette = [((196, 40, 48), (255, 196, 0)), ((24, 92, 178), (255, 255, 255)),
               ((28, 128, 72), (255, 170, 40)), ((112, 62, 30), (255, 176, 66))]
    for i, kind in enumerate(kinds):
        cx = (i % 4) * cell + cell // 2; cy = (i // 4) * cell + cell // 2
        c1, c2 = palette[i % 4]
        dr.rounded_rectangle([cx - 108, cy - 108, cx + 108, cy + 108], 28,
                             fill=(255, 255, 255), outline=(214, 208, 198), width=4)
        icon(dr, kind, cx, cy, 74, c1, c2)
    return texture_overlay(img, 43, 4, 0.03)

def decal_stickers(n=1024):
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
    items = [("PARKIR", (196, 40, 48)), ("MANTAP!", (24, 92, 178)), ("GAS!", (240, 140, 24)),
             ("SABAR YA", (28, 128, 72)), ("TERIMA KASIH", (112, 62, 30)), ("HATI-HATI", (196, 40, 48)),
             ("RP 2.000", (24, 64, 128)), ("LANGGANAN", (18, 110, 96))]
    for i, (txt, c) in enumerate(items):
        cx = (i % 2) * 512 + 256; cy = (i // 2) * 256 + 128
        dr.rounded_rectangle([cx - 226, cy - 86, cx + 226, cy + 86], 42, fill=c + (255,),
                             outline=(255, 255, 255, 255), width=10)
        f = fit_font(dr, txt, 400, 84)
        dr.text((cx, cy), txt, font=f, fill=(255, 255, 255, 255), anchor="mm")
    return img

def gen_decals():
    out = os.path.join(ASSETS, "decals"); total = 0; n = 1024
    jobs = [
        ("batik_kawung.jpg", decal_batik(n, (74, 44, 30), (232, 210, 170), (196, 140, 60), 1, "kawung")),
        ("batik_parang.jpg", decal_batik(n, (30, 52, 92), (214, 226, 244), (240, 190, 90), 2, "parang")),
        ("stripes_navy.jpg", decal_stripes(n, [(26, 44, 84), (240, 240, 236), (196, 40, 48), (240, 240, 236)],
                                           [3, 1, 1, 1], 3)),
        ("stripes_sunset.jpg", decal_stripes(n, [(240, 140, 40), (250, 220, 160), (196, 60, 60), (120, 50, 80)],
                                             [2, 1, 2, 1], 4, horizontal=True)),
        ("floral_merah.jpg", decal_floral(n, (250, 238, 228), (216, 72, 92), (250, 200, 60), (86, 150, 84), 5)),
        ("floral_biru.jpg", decal_floral(n, (34, 58, 96), (150, 196, 240), (250, 226, 150), (70, 140, 110), 6)),
        ("weave_denim.jpg", decal_weave(n, (52, 76, 116), 7)),
        ("weave_kanvas.jpg", decal_weave(n, (196, 178, 146), 8)),
        ("plaid_merah.jpg", decal_plaid(n, (244, 236, 226), (176, 44, 48), (40, 44, 64), 9)),
        ("polka_kuning.jpg", decal_polka(n, (248, 198, 52), (255, 252, 244), 10)),
        ("helmet_merah.jpg", decal_helmet(n, (168, 26, 34), (250, 246, 240), (255, 196, 0), "SIAP GAS", 11)),
        ("helmet_biru.jpg", decal_helmet(n, (20, 70, 150), (16, 24, 40), (120, 210, 250), "PELAN TAPI PASTI", 12)),
        ("helmet_hijau.jpg", decal_helmet(n, (22, 110, 66), (250, 246, 240), (255, 170, 40), "ANTAR CEPAT", 13)),
        ("livery_ojek.jpg", decal_livery(2048, 512, (22, 120, 64), (250, 246, 240), (255, 190, 40), "ANTAR AJA", 14)),
        ("livery_kurir.jpg", decal_livery(2048, 512, (196, 84, 24), (40, 44, 64), (250, 226, 150), "KIRIM KILAT", 15)),
        ("livery_taksi.jpg", decal_livery(2048, 512, (238, 186, 32), (36, 40, 52), (250, 250, 246), "TAKSI KOTA", 16)),
        ("face_atlas.jpg", decal_face_atlas()),
        ("accessory_atlas.jpg", decal_accessory_atlas()),
        ("stickers.png", decal_stickers()),
    ]
    for name, img in jobs:
        total += save(img, os.path.join(out, name), 86)
    print(f"  decals {len(jobs)} files done")
    return total

# ---------------------------------------------------------------- art
def enhance(src, w=1920, h=1080, seed=0):
    img = Image.open(src).convert("RGB")
    # cover-crop to 16:9 then upscale
    tw, th = img.size; target = w / h
    if tw / th > target:
        nw = int(th * target); x = (tw - nw) // 2; img = img.crop((x, 0, x + nw, th))
    else:
        nh = int(tw / target); y = (th - nh) // 2; img = img.crop((0, y, tw, y + nh))
    img = img.resize((w, h), Image.LANCZOS)
    img = ImageEnhance.Color(img).enhance(1.14)
    img = ImageEnhance.Contrast(img).enhance(1.07)
    img = ImageEnhance.Sharpness(img).enhance(1.6)
    a = np.asarray(img).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    a *= (1 - 0.30 * smooth(dist, 0.55, 1.45))[..., None]          # vignette
    rng = np.random.default_rng(seed)
    a += rng.normal(0, 3.2, (h, w))[..., None]                     # film grain
    return to_img(a)

def caption_bar(img, title, sub=None):
    W, H = img.size
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(overlay)
    for i in range(300):  # bottom gradient
        dr.line([0, H - 300 + i, W, H - 300 + i], fill=(10, 14, 22, int(215 * i / 300)))
    dr.rectangle([72, H - 196, 88, H - 84], fill=(255, 190, 40, 255))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    dr = ImageDraw.Draw(img)
    dr.text((120, H - 204), title, font=fit_font(dr, title, W - 220, 74),
            fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    if sub:
        dr.text((122, H - 112), sub, font=fit_font(dr, sub, W - 220, 42, bold=False),
                fill=(255, 214, 120))
    return img

def gen_art():
    out = os.path.join(ASSETS, "art"); total = 0
    v2 = os.path.join(FILES, "qa-v2"); v21 = os.path.join(FILES, "qa-v21")
    # loading: collage of three shots + big title
    base = enhance(os.path.join(v2, "06-senja.png"), seed=101)
    for i, name in enumerate(["02-motor-datang.png", "10-ojek-parkir.png"]):
        thumb = enhance(os.path.join(v21, name), 640, 360, seed=102 + i)
        thumb = ImageEnhance.Brightness(thumb).enhance(0.92)
        x = 90 + i * 700
        base.paste(thumb, (x, 640))
        ImageDraw.Draw(base).rectangle([x, 640, x + 640, 1000], outline=(255, 190, 40), width=6)
    dr = ImageDraw.Draw(base)
    dr.rectangle([0, 0, 1920, 300], fill=(10, 16, 28))
    dr.rectangle([0, 300, 1920, 316], fill=(255, 190, 40))
    text_c(dr, 960, 52, "KANG PARKIR SIMULATOR", fit_font(dr, "KANG PARKIR SIMULATOR", 1700, 128),
           (255, 255, 255), stroke=3, stroke_fill=(0, 0, 0))
    text_c(dr, 960, 208, "Atur parkir, jaga pelanggan, kejar target harian!",
           font(46, bold=False), (255, 214, 120))
    text_c(dr, 960, 1012, "Memuat...", font(44), (255, 255, 255), stroke=2, stroke_fill=(0, 0, 0))
    total += save(base, os.path.join(out, "loading.jpg"), 88)

    intros = [
        ("02-gameplay.png", v2, "Hari Pertama Jadi Kang Parkir",
         "Sambut kendaraan yang datang dan arahkan ke petak kosong."),
        ("03-tanda-seru.png", v2, "Ada yang Butuh Bantuan!",
         "Perhatikan tanda seru — pelanggan menunggu diarahkan."),
        ("05-event-mewah.png", v2, "Tamu Spesial Datang",
         "Mobil mewah memberi tip besar kalau parkirnya rapi."),
        ("07-malam.png", v2, "Shift Malam Dimulai",
         "Lampu menyala, jalanan tetap ramai. Tetap waspada!"),
    ]
    for i, (name, folder, title, sub) in enumerate(intros, 1):
        img = caption_bar(enhance(os.path.join(folder, name), seed=110 + i), title, sub)
        total += save(img, os.path.join(out, f"intro{i}.jpg"), 88)

    gallery = [
        ("04-motor-parkir.png", v21, "Parkir Rapi, Hati Tenang"),
        ("08-bebek-parkir.png", v21, "Motor Bebek Setia"),
        ("09-sport-parkir.png", v21, "Motor Sport Ngejreng"),
        ("10-ojek-parkir.png", v21, "Abang Ojek Mampir"),
        ("06-senja.png", v2, "Senja di Lahan Parkir"),
        ("08-hujan.png", v2, "Hujan Tetap Kerja"),
        ("04-timing-bar.png", v2, "Timing yang Pas"),
        ("07-motor-kabur.png", v21, "Eh, Jangan Kabur!"),
    ]
    for i, (name, folder, title) in enumerate(gallery, 1):
        img = caption_bar(enhance(os.path.join(folder, name), seed=120 + i), title,
                          "Kang Parkir Simulator")
        total += save(img, os.path.join(out, f"gallery{i}.jpg"), 88)
    print("  art 13 files done")
    return total

# ---------------------------------------------------------------- main
def report():
    cats = {}
    for dirpath, _, files in os.walk(ASSETS):
        for f in files:
            p = os.path.join(dirpath, f)
            rel = os.path.relpath(p, ASSETS)
            cat = rel.split(os.sep)[0]
            if cat == "textures":
                cat = "textures/" + rel.split(os.sep)[1]
            cats.setdefault(cat, []).append((rel, os.path.getsize(p)))
    grand = 0
    for cat in sorted(cats):
        size = sum(s for _, s in cats[cat]); grand += size
        print(f"{cat:18s} {len(cats[cat]):3d} files  {size/1e6:7.2f} MB")
    print(f"{'TOTAL':18s} {sum(len(v) for v in cats.values()):3d} files  {grand/1e6:7.2f} MB")
    return cats, grand

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["textures", "lapak", "decals", "art"])
    args = ap.parse_args()
    jobs = {"textures": gen_textures, "lapak": gen_lapak,
            "decals": gen_decals, "art": gen_art}
    for name, fn in jobs.items():
        if args.only and args.only != name:
            continue
        print(f"[{name}] generating...")
        fn()
    report()
