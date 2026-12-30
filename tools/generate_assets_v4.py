#!/usr/bin/env python3
"""Kang Parkir Simulator v4 — procedural image assets (original, generic ID).

Output: ../public/assets/v4/{textures,lapak,decals,art}/...
Reuses noise/drawing helpers + lapak palettes from generate_assets.py (v3).
Usage: python3 generate_assets_v4.py [--only textures|lapak|decals|art]
Env: QS quality scale (default 1.0).
"""
import argparse, importlib.util, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, "public", "assets", "v4")

_spec = importlib.util.spec_from_file_location("gen_v3", os.path.join(HERE, "generate_assets.py"))
v3 = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(v3)
# redirect v3 save() into v4 tree (save uses path arg; only QS/font helpers shared)
vnoise, fbm, grids, mix, shade, smooth, to_img = v3.vnoise, v3.fbm, v3.grids, v3.mix, v3.shade, v3.smooth, v3.to_img
normal_map, font, fit_font, text_c, vgrad = v3.normal_map, v3.font, v3.fit_font, v3.text_c, v3.vgrad
texture_overlay, icon, LAPAK = v3.texture_overlay, v3.icon, v3.LAPAK

def save(img, path, quality=86):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith(".png"):
        img.save(path, optimize=True)
    else:
        img.convert("RGB").save(path, quality=v3.q(quality), subsampling=1,
                                optimize=True, progressive=True)
    return os.path.getsize(path)

def speck(rng, n, lo=0.97):
    return smooth(rng.random((n, n), dtype=np.float32), lo, 1.0)

# ---------------------------------------------------------------- materials
# each: (albedo HxWx3 float, height, roughness 0..1, normal_strength)
def mat_concrete(n, rng):
    X, Y = grids(n)
    big, fine = fbm(n, 3, 4, rng), fbm(n, 56, 4, rng)
    seam = ((np.abs((X*2) % 1 - 0) < 0.006) | (np.abs((Y*2) % 1) < 0.006)).astype(np.float32)
    seam = np.maximum(seam, ((X < 0.004) | (Y < 0.004)).astype(np.float32))
    # form-tie holes at quarter points
    hole = np.zeros((n, n), np.float32)
    for cy in (0.25, 0.75):
        for cx in (0.25, 0.75):
            d = np.sqrt((X-cx)**2 + (Y-cy)**2)
            hole = np.maximum(hole, smooth(d, 0.022, 0.010))
    streak = vnoise(n, 5, 180, rng)
    stain = smooth(streak * fbm(n, 4, 3, rng), 0.40, 0.72)
    crack = 1 - smooth(np.abs(fbm(n, 7, 5, rng) - 0.5), 0.0, 0.014)
    col = mix((148, 146, 140), (188, 186, 178), big)
    col = shade(col, 0.84 + 0.32 * fine)
    col = mix(col, (210, 206, 196), speck(rng, n, 0.975) * 0.7)
    col = mix(col, (96, 94, 90), speck(rng, n, 0.98) * 0.8)
    col = mix(col, (118, 112, 100), stain * 0.55)
    col = mix(col, (104, 116, 88), smooth(fbm(n, 9, 3, rng), 0.70, 0.92) * 0.35)
    col = mix(col, (88, 86, 82), np.maximum(seam, hole) * 0.85)
    col = mix(col, (80, 78, 74), crack * 0.28)
    h = fine * 0.5 - seam * 0.8 - hole * 0.9 - crack * 0.6
    r = np.clip(0.92 - stain * 0.12 + (fine - .5) * 0.1, 0.45, 1)
    return col, h, r, 2.0

def mat_brick(n, rng):
    X, Y = grids(n)
    rows, cols = 14, 4
    row = np.floor(Y * rows).astype(int)
    off = (row % 2) * 0.5
    bx = np.floor(X * cols + off).astype(int) % cols
    fx, fy = (X * cols + off) % 1, (Y * rows) % 1
    mortar = ((fx < 0.045) | (fx > 0.955) | (fy < 0.11) | (fy > 0.89)).astype(np.float32)
    per = rng.random((rows, cols), dtype=np.float32)[row % rows, bx]
    per2 = rng.random((rows, cols), dtype=np.float32)[row % rows, bx]
    fine = fbm(n, 64, 4, rng)
    chip = smooth(vnoise(n, 220, 220, rng), 0.80, 0.96)
    col = mix((150, 66, 48), (196, 102, 70), per)
    col = mix(col, (120, 58, 52), smooth(per2, 0.72, 0.95) * 0.65)   # burnt bricks
    col = mix(col, (206, 150, 110), smooth(per2, 0.0, 0.18) * 0.55)  # pale bricks
    col = shade(col, 0.80 + 0.40 * fine)
    col = mix(col, (226, 214, 196), speck(rng, n, 0.982) * 0.6)
    col = mix(col, (92, 52, 42), chip * 0.55)
    col = mix(col, (198, 188, 170), mortar * 0.96)
    col = shade(col, 1 - 0.25 * smooth(fbm(n, 5, 3, rng), 0.6, 0.9))  # grime
    bevel = smooth(np.minimum(np.minimum(fx, 1-fx) * cols, np.minimum(fy, 1-fy) * rows), 0, 0.10)
    h = bevel * 0.85 + fine * 0.3 - mortar * 0.7 - chip * 0.4
    r = np.clip(0.94 - (1-mortar) * 0.04 + (fine-.5)*0.08, 0.5, 1)
    return col, h, r, 3.0

def mat_wood(n, rng):
    X, Y = grids(n)
    planks = 6
    plank = np.floor(Y * planks).astype(int)
    fy = (Y * planks) % 1
    per = rng.random(planks, dtype=np.float32)[plank]
    warp = fbm(n, 6, 4, rng)
    grain = 0.5 + 0.5 * np.sin((Y * planks * 14 + warp * 5 + per * 9) * 2 * np.pi)
    grain = grain ** 1.6
    fine = fbm(n, 80, 3, rng)
    gap = ((fy < 0.035) | (fy > 0.965)).astype(np.float32)
    # knots (interior, away from edges)
    knot = np.zeros((n, n), np.float32); knotring = np.zeros((n, n), np.float32)
    for _ in range(9):
        cx, cy = rng.uniform(0.12, 0.88), (rng.integers(0, planks) + rng.uniform(0.3, 0.7)) / planks
        d = np.sqrt(((X-cx) * 1.6)**2 + ((Y-cy) * 4.5)**2)
        knot = np.maximum(knot, smooth(d, 0.045, 0.012))
        knotring = np.maximum(knotring, 0.5 + 0.5*np.sin(d * 260) * smooth(d, 0.14, 0.04))
    nail = np.zeros((n, n), np.float32)
    for p in range(planks):
        for cx in (0.06, 0.94):
            d = np.sqrt((X-cx)**2 + (Y-(p+0.5)/planks)**2)
            nail = np.maximum(nail, smooth(d, 0.012, 0.006))
    col = mix((140, 94, 56), (186, 134, 84), per)
    col = shade(col, 0.78 + 0.38 * grain)
    col = shade(col, 0.90 + 0.20 * fine)
    col = mix(col, (96, 60, 34), knotring * 0.45)
    col = mix(col, (64, 38, 22), knot * 0.9)
    col = mix(col, (70, 48, 32), gap * 0.95)
    col = mix(col, (52, 52, 56), nail)
    col = mix(col, (168, 158, 140), smooth(fbm(n, 4, 3, rng), 0.66, 0.9) * 0.28)  # sun bleach
    h = grain * 0.35 + fine * 0.2 - gap * 0.9 - knot * 0.5 + nail * 0.3
    r = np.clip(0.78 - grain * 0.10 + (fine-.5)*0.1 + gap*0.15, 0.35, 1)
    return col, h, r, 2.4

def mat_metal(n, rng):
    X, Y = grids(n)
    brush = vnoise(n, 8, 900, rng)          # vertical brushing
    brush2 = vnoise(n, 3, 240, rng)
    panel = ((np.abs((X*2) % 1) < 0.005) | (np.abs((Y*2) % 1) < 0.005) |
             (X < 0.003) | (Y < 0.003)).astype(np.float32)
    rivet = np.zeros((n, n), np.float32)
    for cy in np.linspace(0.04, 0.96, 12):
        for cx in (0.03, 0.47, 0.53, 0.97):
            d = np.sqrt((X-cx)**2 + (Y-cy)**2)
            rivet = np.maximum(rivet, smooth(d, 0.011, 0.005))
    rust = smooth(fbm(n, 7, 5, rng) * (0.5 + vnoise(n, 6, 160, rng)), 0.60, 0.84)
    scratch = smooth(vnoise(n, 500, 14, rng), 0.86, 0.99)
    col = mix((128, 136, 144), (172, 180, 188), brush2)
    col = shade(col, 0.86 + 0.28 * brush)
    col = mix(col, (150, 84, 46), rust * 0.62)
    col = mix(col, (104, 58, 36), smooth(rust, 0.6, 1.0) * 0.7)
    col = mix(col, (214, 222, 230), scratch * 0.65)
    col = mix(col, (72, 78, 86), panel * 0.9)
    col = shade(col, 0.82 + 0.36 * rivet)
    h = brush * 0.18 - panel * 0.7 + rivet * 0.8 + rust * 0.45
    r = np.clip(0.42 + rust * 0.5 + (brush-.5)*0.12 - scratch*0.15, 0.12, 1)
    return col, h, r, 2.2

def mat_plastic(n, rng):
    X, Y = grids(n)
    # molded crate-style diamond ribs
    d1 = np.abs(((X + Y) * 9) % 1 - 0.5); d2 = np.abs(((X - Y) * 9) % 1 - 0.5)
    rib = smooth(np.minimum(d1, d2), 0.16, 0.05)
    stipple = vnoise(n, 420, 420, rng)
    big = fbm(n, 4, 4, rng)
    scuff = smooth(vnoise(n, 300, 40, rng), 0.84, 0.99)
    col = mix((34, 96, 168), (58, 128, 196), big)       # blue crate plastic
    col = shade(col, 0.80 + 0.34 * rib)
    col = shade(col, 0.92 + 0.16 * stipple)
    col = mix(col, (196, 220, 244), scuff * 0.5)
    col = mix(col, (24, 62, 112), smooth(fbm(n, 8, 3, rng), 0.66, 0.9) * 0.4)
    h = rib * 0.8 + stipple * 0.25
    r = np.clip(0.52 - rib * 0.14 + (stipple-.5)*0.14 + scuff*0.2, 0.18, 1)
    return col, h, r, 2.6

def mat_leather(n, rng):
    X, Y = grids(n)
    cells = fbm(n, 42, 4, rng)
    crease = 1 - smooth(np.abs(cells - 0.5), 0.0, 0.05)
    pores = rng.random((n, n), dtype=np.float32)
    big = fbm(n, 3, 4, rng)
    seam = ((np.abs(Y - 0.5) < 0.004)).astype(np.float32)
    stitch = ((np.abs(Y - 0.462) < 0.006) | (np.abs(Y - 0.538) < 0.006)) & (((X * 36) % 1) < 0.55)
    col = mix((96, 56, 34), (140, 88, 52), big)
    col = shade(col, 0.82 + 0.36 * cells)
    col = mix(col, (66, 38, 24), crease * 0.55)
    col = shade(col, 0.90 + 0.20 * pores)
    col = mix(col, (172, 124, 82), smooth(big, 0.68, 0.92) * 0.4)  # worn sheen patches
    col = mix(col, (52, 30, 20), seam * 0.9)
    col = mix(col, (232, 206, 160), stitch.astype(np.float32) * 0.95)
    h = cells * 0.55 - crease * 0.5 + pores * 0.12 - seam * 0.6 + stitch * 0.35
    r = np.clip(0.62 - smooth(big, 0.68, 0.92) * 0.22 + crease * 0.18, 0.25, 1)
    return col, h, r, 2.4

def mat_dashboard(n, rng):
    X, Y = grids(n)
    pebble = vnoise(n, 360, 360, rng)
    pebble2 = vnoise(n, 140, 140, rng)
    big = fbm(n, 3, 3, rng)
    seam = (np.abs(Y - 0.78) < 0.004).astype(np.float32)
    stitch = (np.abs(Y - 0.745) < 0.005) & (((X * 40) % 1) < 0.5)
    vent = np.zeros((n, n), np.float32)   # speaker/vent dot grid band
    gx, gy = (X * 48) % 1, (Y * 48) % 1
    dots = (np.sqrt((gx-.5)**2 + (gy-.5)**2) < 0.20) & (Y > 0.08) & (Y < 0.30)
    vent = dots.astype(np.float32)
    dust = smooth(fbm(n, 10, 3, rng), 0.62, 0.88)
    col = mix((38, 40, 46), (62, 64, 72), big)
    col = shade(col, 0.78 + 0.44 * pebble)
    col = shade(col, 0.90 + 0.20 * pebble2)
    col = mix(col, (128, 122, 110), dust * 0.30)
    col = mix(col, (14, 14, 18), np.maximum(seam, vent) * 0.95)
    col = mix(col, (196, 84, 52), stitch.astype(np.float32) * 0.9)  # orange stitching
    h = pebble * 0.6 + pebble2 * 0.3 - seam * 0.7 - vent * 0.8 + stitch * 0.3
    r = np.clip(0.72 - dust * 0.1 + (pebble-.5)*0.16, 0.3, 1)
    return col, h, r, 2.6

def mat_fabric(n, rng):
    X, Y = grids(n)
    warp = ((np.floor(X * 256).astype(int) % 2) == 0)
    weft = ((np.floor(Y * 256).astype(int) % 2) == 0)
    weave = (warp ^ weft).astype(np.float32)
    thread = 0.5 + 0.5 * np.sin(X * 256 * 2 * np.pi) * np.sin(Y * 256 * 2 * np.pi)
    band = smooth(np.abs((Y * 3) % 1 - 0.5), 0.30, 0.24)   # woven stripe bands
    big = fbm(n, 5, 4, rng)
    col = mix((52, 84, 128), (78, 112, 158), big)
    col = mix(col, (226, 220, 204), band * 0.55)
    col = mix(col, (196, 64, 56), smooth(np.abs((Y*3) % 1 - 0.5), 0.07, 0.04) * 0.75)
    col = shade(col, 0.80 + 0.28 * weave + 0.14 * thread)
    col = shade(col, 0.94 + 0.12 * rng.random((n, n), dtype=np.float32))
    h = weave * 0.55 + thread * 0.35
    r = np.clip(0.94 - band * 0.05 + (weave-.5)*0.06, 0.5, 1)
    return col, h, r, 2.2

def mat_dirt(n, rng):
    X, Y = grids(n)
    clump = fbm(n, 26, 5, rng); big = fbm(n, 4, 4, rng)
    stones = smooth(vnoise(n, 200, 200, rng), 0.74, 0.95)
    crack = 1 - smooth(np.abs(fbm(n, 9, 5, rng) - 0.5), 0.0, 0.016)
    roots = smooth(vnoise(n, 18, 300, rng), 0.78, 0.97)
    col = mix((92, 66, 44), (140, 108, 72), big)
    col = shade(col, 0.72 + 0.56 * clump)
    col = mix(col, (168, 158, 142), stones * 0.75)
    col = mix(col, (196, 172, 128), speck(rng, n, 0.975) * 0.7)
    col = mix(col, (58, 42, 30), crack * 0.45)
    col = mix(col, (74, 56, 38), roots * 0.6)
    col = mix(col, (84, 104, 56), smooth(fbm(n, 8, 3, rng), 0.70, 0.92) * 0.35)
    h = clump * 0.9 + stones * 0.6 - crack * 0.8
    r = np.clip(0.97 - stones * 0.12 + (clump-.5)*0.05, 0.55, 1)
    return col, h, r, 3.0

def mat_gravel(n, rng):
    # individual drawn stones (wrapped for tiling) over dark sandy soil
    img = Image.new("RGB", (n, n), (84, 74, 62)); dr = ImageDraw.Draw(img)
    mask = Image.new("L", (n, n), 0); md = ImageDraw.Draw(mask)
    tones = [(150,146,138),(168,160,148),(128,122,114),(146,128,106),
             (112,118,128),(178,168,150),(134,116,96),(158,150,140)]
    for _ in range(2400):
        cx, cy = rng.uniform(0, n), rng.uniform(0, n)
        rx, ry = rng.uniform(16, 52), rng.uniform(12, 38)
        c = tones[int(rng.integers(0, len(tones)))]
        c = tuple(max(0, min(255, v + int(rng.integers(-16, 17)))) for v in c)
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                if abs(ox) and not (cx < 60 or cx > n-60): continue
                if abs(oy) and not (cy < 60 or cy > n-60): continue
                dr.ellipse([cx-rx+ox, cy-ry+oy, cx+rx+ox, cy+ry+oy],
                           fill=tuple(max(0, v-34) for v in c))
                dr.ellipse([cx-rx*0.88+ox, cy-ry*0.92+oy, cx+rx*0.88+ox, cy+ry*0.78+oy], fill=c)
                dr.ellipse([cx-rx*0.45+ox, cy-ry*0.62+oy, cx+rx*0.25+ox, cy-ry*0.05+oy],
                           fill=tuple(min(255, v+30) for v in c))
                md.ellipse([cx-rx+ox, cy-ry+oy, cx+rx+ox, cy+ry+oy], fill=200)
    fine = fbm(n, 90, 4, rng)
    col = np.asarray(img).astype(np.float32)
    col = shade(col, 0.88 + 0.24 * fine)
    col = mix(col, (122, 104, 80), smooth(fbm(n, 6, 3, rng), 0.64, 0.9) * 0.30)
    h = np.asarray(mask.filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255.0
    h = h * 0.9 + fine * 0.25
    r = np.clip(0.92 - h * 0.16 + (fine-.5)*0.06, 0.45, 1)
    return col, h, r, 3.2

def mat_tile(n, rng):
    X, Y = grids(n)
    t = 4
    tx, ty = np.floor(X*t).astype(int), np.floor(Y*t).astype(int)
    fx, fy = (X*t) % 1, (Y*t) % 1
    grout = ((fx < 0.035) | (fx > 0.965) | (fy < 0.035) | (fy > 0.965)).astype(np.float32)
    checker = ((tx + ty) % 2).astype(np.float32)
    diamond = (np.abs(fx-.5) + np.abs(fy-.5) < 0.26).astype(np.float32)
    ring = (np.abs(np.sqrt((fx-.5)**2 + (fy-.5)**2) - 0.16) < 0.035).astype(np.float32)
    per = rng.random((t, t), dtype=np.float32)[ty % t, tx % t]
    fine = fbm(n, 60, 3, rng)
    col = mix((232, 238, 236), (196, 224, 220), per)
    col = mix(col, (24, 128, 128), checker * 0.92)
    col = mix(col, (240, 196, 84), diamond * checker * 0.9)
    col = mix(col, (24, 128, 128), diamond * (1-checker) * 0.85)
    col = mix(col, (250, 250, 246), ring * 0.8)
    col = shade(col, 0.92 + 0.16 * fine)
    col = shade(col, 1 - 0.18 * smooth(fbm(n, 6, 3, rng), 0.66, 0.92))  # soap/grime
    col = mix(col, (172, 166, 154), grout * 0.96)
    bevel = smooth(np.minimum(np.minimum(fx, 1-fx), np.minimum(fy, 1-fy)) * t, 0, 0.06)
    h = bevel * 0.7 + diamond * 0.15 - grout * 0.8
    r = np.clip(0.16 + grout * 0.7 + (fine-.5)*0.08, 0.06, 1)
    return col, h, r, 2.6

def mat_glassblock(n, rng):
    X, Y = grids(n)
    t = 4
    fx, fy = (X*t) % 1, (Y*t) % 1
    mortar = ((fx < 0.06) | (fx > 0.94) | (fy < 0.06) | (fy > 0.94)).astype(np.float32)
    wave = 0.5 + 0.5 * np.sin((fx * 5 + 0.8*np.sin(fy * 9)) * 2*np.pi) \
                 * np.sin((fy * 5 + 0.8*np.sin(fx * 9)) * 2*np.pi)
    inner = smooth(np.minimum(np.minimum(fx, 1-fx), np.minimum(fy, 1-fy)), 0.06, 0.20)
    glow = smooth(np.sqrt((fx-.5)**2 + (fy-.5)**2), 0.55, 0.05)
    fine = fbm(n, 70, 3, rng)
    col = mix((120, 196, 200), (196, 238, 238), wave * 0.65 + glow * 0.35)
    col = shade(col, 0.82 + 0.30 * inner)
    col = shade(col, 0.94 + 0.12 * fine)
    col = mix(col, (240, 252, 250), smooth(wave, 0.82, 1.0) * 0.55)
    col = mix(col, (188, 184, 172), mortar * 0.97)
    h = inner * 0.75 + wave * 0.30 - mortar * 0.85
    r = np.clip(0.22 + mortar * 0.65 - wave * 0.08, 0.08, 1)
    return col, h, r, 2.8

MATERIALS = {
    "concrete": mat_concrete, "brick": mat_brick, "wood": mat_wood,
    "metal": mat_metal, "plastic": mat_plastic, "leather": mat_leather,
    "dashboard": mat_dashboard, "fabric": mat_fabric, "dirt": mat_dirt,
    "gravel": mat_gravel, "tile": mat_tile, "glassblock": mat_glassblock,
}
TIERS = {"tinggi": (2048, 1024, 86, 84), "sedang": (1024, 512, 85, 82),
         "rendah": (512, 256, 83, 80)}

def gen_textures():
    total = 0
    for i, (name, fn) in enumerate(MATERIALS.items()):
        rng = np.random.default_rng(4100 + i * 131)
        albedo, height, rough, strength = fn(2048, rng)
        alb = to_img(albedo)
        h_img = Image.fromarray(height.astype(np.float32), mode="F")
        r_img = Image.fromarray((rough * 255).astype(np.float32), mode="F")
        for tier, (asz, msz, aq, mq) in TIERS.items():
            d = os.path.join(ASSETS, "textures", tier)
            total += save(alb.resize((asz, asz), Image.LANCZOS),
                          os.path.join(d, f"{name}_albedo.jpg"), aq)
            hs = np.asarray(h_img.resize((msz, msz), Image.BILINEAR))
            total += save(normal_map(hs, strength * (msz/1024) ** 0.5),
                          os.path.join(d, f"{name}_normal.jpg"), mq)
            rs = np.asarray(r_img.resize((msz, msz), Image.BILINEAR))
            total += save(to_img(np.stack([rs]*3, -1)),
                          os.path.join(d, f"{name}_roughness.jpg"), mq)
        print(f"  texture {name} done", flush=True)
    return total

# ---------------------------------------------------------------- lapak v4
# secondary palette + new copy per place (generic, no real brands)
V4 = {
 "martbiru": dict(alt=(0, 150, 190), sky=((250, 196, 140), (252, 232, 200)), tod="pagi",
   sign2=("PARKIR MOTOR", "Di Sini  •  Buka 24 Jam", "KASIR DI DALAM"),
   poster3=("BELANJA BULANAN", [("Beras Premium 5 kg", "Rp62.500", "bag"),
     ("Deterjen Cair", "Rp21.900", "bottle"), ("Kopi Bubuk 200 g", "Rp18.500", "cup")]),
   banner2="ANTAR BELANJA KE RUMAH  •  GRATIS ONGKIR SEKITAR SINI",
   props=[("Keranjang","bag"),("Kasir","star"),("Kulkas Minuman","bottle"),("Rak Roti","bag"),
          ("Galon Isi Ulang","bottle"),("Timbangan","star"),("Promo","star"),("Parkir","helmet"),
          ("Kantong Belanja","bag"),("Susu Segar","bottle"),("Mie Instan","bowl"),("Buah Potong","fruit")]),
 "martmerah": dict(alt=(240, 120, 30), sky=((90, 70, 130), (240, 150, 110)), tod="senja",
   sign2=("PROMO HARI INI", "Diskon s.d. 40%", "PARKIR LUAS DI BELAKANG"),
   poster3=("TEBUS MURAH", [("Minyak Goreng 1 L", "Rp15.900", "bottle"),
     ("Telur 10 Butir", "Rp19.500", "fruit"), ("Gula Pasir 1 kg", "Rp15.500", "bag")]),
   banner2="BELI 2 GRATIS 1  •  SETIAP HARI JUMAT  •  STOK TERBATAS",
   props=[("Troli","bag"),("Kasir Cepat","star"),("Freezer Es Krim","bottle"),("Rak Biskuit","bag"),
          ("Isi Pulsa","star"),("Tarik Tunai","star"),("Parkir Mobil","helmet"),("Kantong Kain","bag"),
          ("Teh Botol","bottle"),("Sabun Cuci","bottle"),("Kopi Sachet","cup"),("Camilan","fruit")]),
 "warkop": dict(alt=(255, 90, 120), sky=((18, 24, 58), (52, 44, 88)), tod="malam",
   sign2=("NGOPI DULU", "Buka s.d. Jam 2 Malam", "WI-FI GRATIS"),
   poster3=("PAKET BEGADANG", [("Kopi + Gorengan", "Rp8.000", "cup"),
     ("Mie Telur Kornet", "Rp15.000", "bowl"), ("Es Susu Soda", "Rp9.000", "cup")]),
   banner2="NONTON BOLA BARENG  •  LAYAR LEBAR  •  PARKIR MOTOR DI DEPAN",
   props=[("Ketel Air","cup"),("Gelas Kopi","cup"),("Piring Gorengan","bowl"),("Kompor Gas","star"),
          ("Bangku Panjang","bag"),("Kipas Angin","star"),("Gitar Akustik","star"),("Papan Menu","book"),
          ("Toples Kerupuk","bowl"),("Susu Kaleng","bottle"),("Teh Celup","cup"),("Asbak","bowl")]),
 "pasar": dict(alt=(240, 180, 30), sky=((170, 210, 235), (246, 240, 214)), tod="pagi",
   sign2=("PINTU TIMUR", "Los Sayur & Buah", "PARKIR DI SEBELAH KANAN"),
   poster3=("PANEN RAYA", [("Bawang Merah", "Rp32.000/kg", "veg"),
     ("Ayam Potong", "Rp36.000/kg", "star"), ("Ikan Kembung", "Rp28.000/kg", "star")]),
   banner2="JAGA BARANG BAWAAN  •  TIMBANG ULANG GRATIS  •  PASAR BERSIH",
   props=[("Keranjang Bambu","bag"),("Timbangan Gantung","star"),("Karung Beras","bag"),("Krat Sayur","veg"),
          ("Payung Lapak","star"),("Gerobak Dorong","bag"),("Kantong Plastik","bag"),("Pisau Dapur","star"),
          ("Cabai Rawit","veg"),("Buah Mangga","fruit"),("Kelapa Parut","fruit"),("Daun Pisang","veg")]),
 "kampus": dict(alt=(120, 60, 180), sky=((120, 190, 240), (220, 240, 252)), tod="siang",
   sign2=("GERBANG UTAMA", "Tamu Lapor di Pos Satpam", "PARKIR MAHASISWA →"),
   poster3=("SEMINAR & LOMBA", [("Seminar Wirausaha", "Sabtu, Aula B", "star"),
     ("Lomba Debat", "Pendaftaran Dibuka", "book"), ("Bakti Sosial", "Desa Binaan", "star")]),
   banner2="WISUDA PERIODE INI  •  SELAMAT UNTUK PARA LULUSAN  •  AREA FOTO DI TAMAN",
   props=[("Buku Teks","book"),("Tas Ransel","bag"),("Laptop","star"),("Sepeda Kampus","helmet"),
          ("Kartu Mahasiswa","book"),("Botol Minum","bottle"),("Papan Pengumuman","book"),("Bendera Fakultas","star"),
          ("Kopi Kantin","cup"),("Roti Kantin","bag"),("Helm Mahasiswa","helmet"),("Toga Wisuda","star")]),
 "masjid": dict(alt=(30, 160, 150), sky=((250, 160, 110), (120, 90, 150)), tod="magrib",
   sign2=("PARKIR JAMAAH", "Motor di Sisi Barat", "MOHON MATIKAN MESIN"),
   poster3=("KEGIATAN PEKAN INI", [("Kajian Ba'da Magrib", "Rabu & Sabtu", "book"),
     ("Santunan Yatim", "Ahad Pagi", "star"), ("Kerja Bakti", "Sabtu 07.00", "star")]),
   banner2="JAGA KEBERSIHAN & KETENANGAN  •  ALAS KAKI DI RAK  •  TITIPKAN BARANG BERHARGA",
   props=[("Sajadah","book"),("Mukena","bag"),("Sarung","bag"),("Peci","star"),
          ("Al-Qur'an","book"),("Tasbih","star"),("Rak Sepatu","bag"),("Kotak Infaq","bag"),
          ("Karpet Masjid","book"),("Kipas Dinding","star"),("Tempat Wudu","dome"),("Papan Jadwal","book")]),
}
KEYS = list(V4.keys())

def sky_with(img, top, bot, seed, night=False, size=(2048, 1024)):
    W, H = img.size if img is not None else size
    base = vgrad(W, H, top, bot); dr = ImageDraw.Draw(base)
    rng = np.random.default_rng(seed)
    if night:
        for _ in range(180):
            x, y = rng.integers(0, W), rng.integers(0, H//2)
            r = rng.integers(1, 4); dr.ellipse([x-r, y-r, x+r, y+r], fill=(240, 244, 255))
        dr.ellipse([W-330, 60, W-190, 200], fill=(246, 242, 220))
        dr.ellipse([W-290, 48, W-160, 178], fill=top)
    else:
        for _ in range(16):
            cx, cy, s = rng.integers(0, W), rng.integers(30, 320), rng.integers(70, 190)
            c = tuple(min(255, v+18) for v in bot)
            for dx, dy, ss in [(0,0,s),(-s//2,10,s//2),(s//2,8,s//2)]:
                dr.ellipse([cx+dx-ss, cy+dy-ss//3, cx+dx+ss, cy+dy+ss//3], fill=c)
    return base

def person(dr, x, y, s, shirt, pants=(52, 56, 72), skin=(226, 172, 128), hijab=None, arm_up=False):
    """Simple standing figure, feet at y, height ~s."""
    dr.line([x, y-0.52*s, x-0.13*s, y], fill=pants, width=max(3, int(0.09*s)))
    dr.line([x, y-0.52*s, x+0.13*s, y], fill=pants, width=max(3, int(0.09*s)))
    dr.rounded_rectangle([x-0.17*s, y-0.86*s, x+0.17*s, y-0.48*s], int(0.08*s), fill=shirt)
    if arm_up:
        dr.line([x+0.15*s, y-0.80*s, x+0.42*s, y-1.08*s], fill=skin, width=max(3, int(0.07*s)))
        dr.line([x-0.15*s, y-0.80*s, x-0.34*s, y-0.55*s], fill=skin, width=max(3, int(0.07*s)))
    else:
        dr.line([x-0.15*s, y-0.80*s, x-0.32*s, y-0.52*s], fill=skin, width=max(3, int(0.07*s)))
        dr.line([x+0.15*s, y-0.80*s, x+0.32*s, y-0.52*s], fill=skin, width=max(3, int(0.07*s)))
    if hijab:
        dr.ellipse([x-0.17*s, y-1.14*s, x+0.17*s, y-0.76*s], fill=hijab)
        dr.ellipse([x-0.11*s, y-1.06*s, x+0.11*s, y-0.80*s], fill=skin)
    else:
        dr.ellipse([x-0.12*s, y-1.10*s, x+0.12*s, y-0.84*s], fill=skin)
        dr.pieslice([x-0.13*s, y-1.14*s, x+0.13*s, y-0.88*s], 180, 360, fill=(34, 28, 24))

def motorbike(dr, x, y, s, color, rider=None):
    """Side-view motorbike, ground at y, length ~s."""
    for wx in (x-0.34*s, x+0.34*s):
        dr.ellipse([wx-0.13*s, y-0.26*s, wx+0.13*s, y], fill=(26, 26, 30))
        dr.ellipse([wx-0.055*s, y-0.185*s, wx+0.055*s, y-0.075*s], fill=(170, 176, 184))
    dr.polygon([(x-0.34*s, y-0.14*s), (x-0.10*s, y-0.34*s), (x+0.16*s, y-0.34*s),
                (x+0.34*s, y-0.14*s), (x+0.10*s, y-0.12*s), (x-0.16*s, y-0.12*s)], fill=color)
    dr.rounded_rectangle([x-0.30*s, y-0.42*s, x+0.02*s, y-0.33*s], max(1, int(0.03*s)), fill=(30, 30, 36))
    dr.line([x+0.22*s, y-0.30*s, x+0.34*s, y-0.52*s], fill=(40, 40, 46), width=max(3, int(0.035*s)))
    dr.line([x+0.34*s, y-0.52*s, x+0.24*s, y-0.56*s], fill=(40, 40, 46), width=max(3, int(0.03*s)))
    dr.ellipse([x+0.30*s, y-0.44*s, x+0.42*s, y-0.33*s], fill=(255, 240, 180))
    dr.rectangle([x-0.46*s, y-0.30*s, x-0.34*s, y-0.20*s], fill=(36, 36, 42))  # top box
    if rider:
        person(dr, x-0.02*s, y-0.18*s, 0.62*s, rider)
        dr.pieslice([x-0.10*s, y-0.90*s, x+0.06*s, y-0.70*s], 180, 360, fill=(220, 60, 50))

def car(dr, x, y, s, color, taxi=False):
    dr.rounded_rectangle([x-0.5*s, y-0.34*s, x+0.5*s, y-0.08*s], int(0.07*s), fill=color)
    dr.polygon([(x-0.34*s, y-0.34*s), (x-0.20*s, y-0.56*s), (x+0.18*s, y-0.56*s),
                (x+0.36*s, y-0.34*s)], fill=color)
    dr.polygon([(x-0.28*s, y-0.36*s), (x-0.17*s, y-0.52*s), (x-0.02*s, y-0.52*s),
                (x-0.02*s, y-0.36*s)], fill=(170, 210, 228))
    dr.polygon([(x+0.03*s, y-0.36*s), (x+0.03*s, y-0.52*s), (x+0.16*s, y-0.52*s),
                (x+0.30*s, y-0.36*s)], fill=(170, 210, 228))
    for wx in (x-0.32*s, x+0.32*s):
        dr.ellipse([wx-0.11*s, y-0.22*s, wx+0.11*s, y], fill=(24, 24, 28))
        dr.ellipse([wx-0.05*s, y-0.16*s, wx+0.05*s, y-0.06*s], fill=(190, 196, 204))
    dr.ellipse([x+0.42*s, y-0.28*s, x+0.50*s, y-0.20*s], fill=(255, 240, 180))
    dr.rectangle([x-0.5*s, y-0.28*s, x-0.43*s, y-0.20*s], fill=(210, 50, 50))
    if taxi:
        dr.rounded_rectangle([x-0.10*s, y-0.66*s, x+0.10*s, y-0.56*s], 6, fill=(250, 220, 60))
        dr.text((x, y-0.655*s), "TAKSI", font=font(max(12, int(0.07*s))), fill=(30, 30, 30), anchor="ma")

def tree(dr, x, y, s, leaf=(56, 132, 64)):
    dr.polygon([(x-0.05*s, y), (x+0.05*s, y), (x+0.03*s, y-0.55*s), (x-0.03*s, y-0.55*s)],
               fill=(96, 66, 42))
    rng = np.random.default_rng(int(x + y) % 9973)
    for _ in range(9):
        cx, cy = x + rng.uniform(-0.34, 0.34)*s, y - rng.uniform(0.55, 1.05)*s
        r = rng.uniform(0.18, 0.32)*s
        c = tuple(max(0, min(255, v + int(rng.integers(-22, 26)))) for v in leaf)
        dr.ellipse([cx-r, cy-r*0.8, cx+r, cy+r*0.8], fill=c)

def lamp_post(dr, x, y, s, lit=True):
    dr.line([x, y, x, y-s], fill=(60, 64, 72), width=max(3, int(0.03*s)))
    dr.line([x, y-s, x+0.22*s, y-s], fill=(60, 64, 72), width=max(3, int(0.025*s)))
    if lit:
        for r, a in [(0.20, 46), (0.13, 70), (0.075, 110)]:
            dr.ellipse([x+0.22*s-r*s, y-s-r*s, x+0.22*s+r*s, y-s+r*s], fill=(255, 226, 150, a))
    dr.ellipse([x+0.17*s, y-s-0.05*s, x+0.27*s, y-s+0.05*s], fill=(255, 244, 196))

def lapak_facade2(key, d, v):
    W, H = 2048, 1024
    night = v["tod"] in ("malam", "magrib", "senja")
    img = sky_with(None, v["sky"][0], v["sky"][1], 700 + KEYS.index(key), night=(v["tod"] == "malam"))
    dr = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(900 + KEYS.index(key))
    # distant rooftops / skyline
    for i in range(9):
        x = i * 240 + rng.integers(-40, 40); hh = rng.integers(120, 300)
        c = tuple(max(0, c-40) for c in v["sky"][0]) if not night else (34, 38, 66)
        dr.rectangle([x, 700-hh, x+210, 700], fill=c)
        for wy in range(700-hh+26, 680, 44):
            for wx in range(x+22, x+190, 46):
                if rng.random() < 0.55:
                    dr.rectangle([wx, wy, wx+24, wy+28],
                                 fill=(255, 224, 150) if night else (210, 228, 240))
    ground_y = 872
    dr.rectangle([0, ground_y, W, H], fill=(96, 94, 92) if night else (132, 128, 120))
    for x in range(-100, W, 180):
        dr.line([x, ground_y, x-70, H], fill=(84, 82, 80), width=5)
    # parking bay lines foreground
    for i in range(7):
        x = 120 + i * 290
        dr.line([x, H, x+90, ground_y+16], fill=(240, 220, 120), width=9)
    kind = d["kind"]
    if kind == "mosque":
        dr.rectangle([460, 500, 1588, ground_y], fill=d["light"])
        dr.rectangle([460, 500, 1588, 548], fill=d["main"])
        dr.pieslice([760, 180, 1288, 570], 180, 360, fill=v["alt"])
        for a in range(0, 181, 18):
            x = 1024 + 264*math.cos(math.radians(180-a)); y = 375 - 195*math.sin(math.radians(a))
            dr.line([1024, 375, x, y], fill=d["dark"], width=4)
        dr.line([1024, 180, 1024, 104], fill=d["accent"], width=10)
        dr.ellipse([996, 62, 1052, 118], fill=d["accent"])
        for mx in (320, 1728):
            dr.rectangle([mx-48, 330, mx+48, ground_y], fill=d["light"])
            dr.rectangle([mx-64, 430, mx+64, 466], fill=d["main"])
            dr.polygon([(mx-74, 330), (mx+74, 330), (mx, 196)], fill=v["alt"])
            for wy in (520, 640):
                dr.rounded_rectangle([mx-24, wy, mx+24, wy+110], 24, fill=(255, 226, 160))
        for i in range(5):
            x = 580 + i * 196
            dr.rounded_rectangle([x, 620, x+124, ground_y], 62, fill=d["dark"])
            dr.rounded_rectangle([x+14, 634, x+110, ground_y], 48, fill=(255, 226, 160))
        text_c(dr, W//2, 556, d["name"], fit_font(dr, d["name"], 900, 54), d["dark"])
    elif kind == "campus":
        dr.rectangle([240, 340, 1808, ground_y], fill=d["light"])
        dr.polygon([(180, 340), (1868, 340), (1024, 170)], fill=v["alt"])
        dr.rectangle([240, 340, 1808, 402], fill=d["main"])
        text_c(dr, W//2, 348, d["name"], fit_font(dr, d["name"], 1300, 52), (255, 255, 255))
        for r_ in range(2):
            for i in range(9):
                x = 330 + i * 162; y = 450 + r_ * 200
                lit = rng.random() < 0.4
                dr.rectangle([x, y, x+104, y+140], fill=(255, 228, 160) if lit else (110, 156, 196),
                             outline=d["dark"], width=5)
                dr.line([x+52, y, x+52, y+140], fill=d["dark"], width=4)
        dr.rectangle([934, 660, 1114, ground_y], fill=d["dark"])
        for fx, fc in [(420, d["accent"]), (1024, (210, 60, 60)), (1628, v["alt"])]:
            dr.line([fx, 660, fx, 470], fill=(90, 90, 96), width=6)
            dr.polygon([(fx, 470), (fx+120, 500), (fx, 532)], fill=fc)
        dr.rectangle([240, 800, 1808, ground_y], fill=(88, 150, 80))  # hedge
        for x in range(280, 1800, 90):
            dr.ellipse([x-46, 762, x+46, 846], fill=(72, 140, 70))
    elif kind == "market":
        dr.rectangle([100, 400, 1948, ground_y], fill=(240, 230, 210))
        dr.polygon([(60, 400), (1988, 400), (1780, 300), (268, 300)], fill=d["dark"])
        dr.rectangle([100, 400, 1948, 478], fill=v["alt"])
        text_c(dr, W//2, 412, d["name"] + "  •  PINTU TIMUR", fit_font(dr, d["name"], 1400, 60), d["dark"])
        for i in range(4):
            x = 150 + i * 470
            for s_ in range(6):
                c = v["alt"] if s_ % 2 == 0 else (252, 248, 238)
                dr.polygon([(x+s_*72, 500), (x+(s_+1)*72, 500),
                            (x+(s_+1)*72+30, 612), (x+s_*72+30, 612)], fill=c)
            dr.rectangle([x+8, 640, x+440, ground_y], fill=(84, 64, 48))
            for cx_ in range(5):
                for cy_ in range(2):
                    cc = [(216,84,48),(240,170,40),(84,160,72),(200,60,90),(150,90,190)][(cx_+i+cy_) % 5]
                    dr.ellipse([x+30+cx_*82, 664+cy_*96, x+102+cx_*82, 736+cy_*96], fill=cc)
                    dr.ellipse([x+44+cx_*82, 676+cy_*96, x+72+cx_*82, 700+cy_*96], fill=(255,255,255))
            person(dr, x+220, ground_y, 190, [d["main"], v["alt"], (200,80,60), (70,110,180)][i],
                   hijab=(240, 200, 90) if i % 2 else None)
    else:  # store / stall, evening-lit variant
        dr.rectangle([200, 300, 1848, ground_y], fill=d["light"])
        dr.rectangle([200, 300, 1848, 452], fill=v["alt"])
        dr.rectangle([200, 452, 1848, 478], fill=d["accent"])
        icon(dr, d["icon"], 360, 376, 66, (255, 255, 255), d["dark"])
        dr.text((470, 314), d["name"], font=fit_font(dr, d["name"], 1280, 84),
                fill=(255, 255, 255), stroke_width=2, stroke_fill=d["dark"])
        dr.text((476, 408), v["sign2"][2], font=font(38), fill=d["dark"])
        for i in range(3):
            x = 280 + i * 452
            glow = (255, 236, 190) if night else (168, 208, 226)
            dr.rectangle([x, 540, x+392, 842], fill=glow, outline=d["dark"], width=8)
            for sh in range(3):
                y = 606 + sh * 82
                dr.line([x+16, y+50, x+376, y+50], fill=(250, 250, 248), width=8)
                for b in range(7):
                    bc = [(216,84,48),(52,130,200),(240,180,40),(84,170,90),(200,90,160)][(b+sh+i) % 5]
                    dr.rounded_rectangle([x+28+b*50, y, x+62+b*50, y+50], 7, fill=bc)
            dr.polygon([(x+50, 842), (x+210, 540), (x+290, 540), (x+130, 842)], fill=(255,255,255,70))
        dr.rectangle([1640, 540, 1808, ground_y], fill=d["dark"])
        dr.rectangle([1658, 562, 1790, 760], fill=(255, 236, 190) if night else (168, 208, 226))
        text_c(dr, 1724, 782, "BUKA", font(44), d["accent"])
        # string lights for warkop / promo bunting for marts
        for i in range(24):
            x = 220 + i * 70; y = 500 + int(26*math.sin(i/23*math.pi))
            dr.line([x, 486, x+70, 486 + int(26*math.sin((i+1)/23*math.pi))], fill=(60,50,44), width=3)
            dr.ellipse([x+26, y+8, x+44, y+30],
                       fill=[(255,210,90),(255,120,120),(140,220,255),(170,255,170)][i % 4])
    # foreground: parked bikes + kang parkir + trees/lamps
    tree(dr, 130, ground_y+30, 330, (40, 100, 56) if night else (56, 132, 64))
    tree(dr, 1940, ground_y+30, 300, (40, 100, 56) if night else (64, 142, 70))
    lamp_post(dr, 300, ground_y+70, 300, lit=night)
    lamp_post(dr, 1680, ground_y+70, 300, lit=night)
    cols = [(200,60,55),(40,110,190),(240,170,40),(60,160,90),(150,80,190)]
    for i in range(4):
        motorbike(dr, 520 + i*330, ground_y+96, 300, cols[(i+KEYS.index(key)) % 5])
    person(dr, 1024, ground_y+118, 250, (245, 130, 30), arm_up=True)  # kang parkir vest
    dr.rectangle([1024-44, ground_y+118-212, 1024+44, ground_y+118-196], fill=(250, 230, 80))
    return texture_overlay(img.convert("RGB"), 1200 + KEYS.index(key), 6, 0.05)

def lapak_interior(key, d, v):
    W, H = 2048, 1024
    wall = tuple(min(255, c+6) for c in d["light"]) if d["kind"] != "stall" else (238, 222, 196)
    img = vgrad(W, H, wall, tuple(max(0, c-46) for c in wall)); dr = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(1500 + KEYS.index(key))
    # perspective floor
    dr.polygon([(0, H), (W, H), (W-260, 700), (260, 700)], fill=(196, 188, 172))
    for i in range(-4, 13):
        dr.line([260+i*130, 700, i*210, H], fill=(164, 156, 142), width=5)
    for j, y in enumerate((760, 840, 940)):
        dr.line([180-j*60, y, W-180+j*60, y], fill=(164, 156, 142), width=5)
    dr.rectangle([0, 676, W, 706], fill=d["main"])  # skirting band
    # hanging lamps
    for x in (360, 1024, 1688):
        dr.line([x, 0, x, 120], fill=(70, 66, 60), width=6)
        dr.polygon([(x-86, 196), (x+86, 196), (x+40, 118), (x-40, 118)], fill=d["dark"])
        dr.ellipse([x-120, 186, x+120, 300], fill=(255, 232, 170, 110))
        dr.ellipse([x-30, 188, x+30, 226], fill=(255, 244, 200))
    kind = d["kind"]
    if kind in ("store", "market"):
        # shelving walls left/right + centre gondola
        for sx in (90, 1390):
            dr.rectangle([sx, 250, sx+568, 700], fill=(248, 248, 246), outline=d["dark"], width=6)
            for sh in range(4):
                y = 330 + sh * 96
                dr.line([sx+18, y+58, sx+550, y+58], fill=d["main"], width=9)
                for b in range(9):
                    bc = [(216,84,48),(52,130,200),(240,180,40),(84,170,90),(200,90,160),(120,90,60)][int(rng.integers(0,6))]
                    hh = int(rng.integers(38, 58))
                    if kind == "market":  # produce piles in crates
                        dr.rectangle([sx+26+b*58, y+34, sx+78+b*58, y+58], fill=(150,110,72))
                        for px in range(3):
                            dr.ellipse([sx+28+b*58+px*16, y+58-hh, sx+52+b*58+px*16, y+58-hh+26], fill=bc)
                    else:
                        dr.rounded_rectangle([sx+30+b*58, y+58-hh, sx+74+b*58, y+58], 6, fill=bc)
                        dr.rectangle([sx+36+b*58, y+58-hh+12, sx+68+b*58, y+58-hh+26], fill=(255,255,255))
        dr.rectangle([760, 430, 1288, 700], fill=d["main"])
        text_c(dr, 1024, 452, "PROMO" if kind == "store" else "SEGAR", font(64), (255, 255, 255))
        for b in range(6):
            bc = [(240,180,40),(216,84,48),(84,170,90)][b % 3]
            dr.ellipse([800+b*76, 560, 864+b*76, 632], fill=bc)
        person(dr, 700, 880, 300, v["alt"], hijab=(250, 240, 230))
        person(dr, 1400, 900, 320, d["main"])
        dr.rectangle([1330, 760, 1470, 830], fill=(240, 180, 40))  # basket
    elif kind == "stall":  # warkop interior
        dr.rectangle([120, 300, 1928, 430], fill=(52, 38, 28))  # menu board
        text_c(dr, W//2, 322, "MENU  •  KOPI 5RB  •  MIE TELUR 12RB  •  ES TEH 4RB",
               fit_font(dr, "MENU  •  KOPI 5RB  •  MIE TELUR 12RB  •  ES TEH 4RB", 1700, 62), (255, 226, 170))
        dr.rectangle([160, 560, 1888, 620], fill=(140, 94, 56))   # counter
        dr.rectangle([160, 620, 1888, 720], fill=(104, 68, 40))
        for i in range(8):  # jars + cups on counter
            x = 260 + i * 210
            dr.rounded_rectangle([x, 452, x+96, 560], 14, fill=(226, 236, 240), outline=(120,110,96), width=4)
            dr.rectangle([x, 452, x+96, 482], fill=[(200,60,55),(240,170,40),(60,160,90)][i % 3])
            dr.ellipse([x+18, 500, x+78, 548], fill=[(216,150,80),(180,90,50),(240,200,120)][i % 3])
        for i in range(3):  # low tables + seated silhouettes
            x = 420 + i * 560
            dr.rectangle([x-190, 820, x+190, 856], fill=(140, 94, 56))
            dr.rectangle([x-160, 856, x-130, 960], fill=(104, 68, 40))
            dr.rectangle([x+130, 856, x+160, 960], fill=(104, 68, 40))
            icon(dr, "cup", x-70, 782, 34, (250,248,242), (200,60,55))
            icon(dr, "bowl", x+80, 786, 38, (250,248,242), (240,170,40))
            person(dr, x-250, 950, 240, [v["alt"], d["main"], (70,110,180)][i])
        # TV on wall
        dr.rectangle([1560, 120, 1960, 300], fill=(24, 28, 40))
        dr.rectangle([1576, 136, 1944, 284], fill=(70, 160, 90))
        dr.ellipse([1700, 160, 1820, 260], outline=(255,255,255), width=5)
        dr.line([1760, 136, 1760, 284], fill=(255,255,255), width=5)
    elif kind == "campus":
        dr.rectangle([240, 240, 1808, 560], fill=(250, 250, 248), outline=d["dark"], width=8)
        text_c(dr, W//2, 276, "JADWAL KULIAH  •  SEMESTER GENAP", font(62), d["dark"])
        for r_ in range(4):
            y = 380 + r_ * 44
            dr.line([330, y, 1718, y], fill=(196, 206, 220), width=4)
            for c_ in range(5):
                dr.rectangle([360+c_*272, y-26, 360+c_*272+int(rng.integers(90, 200)), y-8],
                             fill=[d["main"], v["alt"], d["accent"]][(r_+c_) % 3])
        for i in range(4):  # desk rows
            x = 360 + i * 430
            dr.rectangle([x-170, 800, x+170, 840], fill=(170, 140, 104))
            dr.rectangle([x-150, 840, x-124, 960], fill=(120, 96, 70))
            dr.rectangle([x+124, 840, x+150, 960], fill=(120, 96, 70))
            dr.rectangle([x-70, 716, x+70, 800], fill=(40, 44, 56))      # laptop
            dr.rectangle([x-58, 728, x+58, 788], fill=(150, 210, 240))
            person(dr, x, 790, 230, [d["main"], v["alt"], (200,80,60), (60,160,90)][i],
                   hijab=(240, 236, 250) if i % 2 else None)
    else:  # mosque interior
        for i in range(5):  # arched windows with light
            x = 250 + i * 360
            dr.rounded_rectangle([x, 220, x+220, 640], 110, fill=(255, 238, 196), outline=d["main"], width=10)
            dr.line([x+110, 220, x+110, 640], fill=d["main"], width=6)
            dr.line([x, 430, x+220, 430], fill=d["main"], width=6)
            dr.polygon([(x+20, 640), (x+200, 640), (x+330, 1024), (x-60, 1024)], fill=(255, 240, 200, 60))
        # prayer rug rows
        for r_ in range(3):
            y = 740 + r_ * 92; inset = r_ * 60
            dr.rectangle([220-inset, y, W-220+inset, y+64], fill=[(24,110,96),(160,44,52),(36,80,140)][r_])
            for x in range(280-inset, W-260+inset, 150):
                dr.polygon([(x, y+32), (x+36, y+8), (x+72, y+32), (x+36, y+56)], outline=(240,220,170), width=4)
        # mihrab centre
        dr.rounded_rectangle([884, 300, 1164, 700], 140, fill=d["main"], outline=d["accent"], width=10)
        dr.rounded_rectangle([924, 340, 1124, 700], 100, fill=d["dark"])
        dr.ellipse([964, 410, 1084, 530], fill=d["accent"])
        dr.ellipse([1000, 396, 1112, 508], fill=d["dark"])
        person(dr, 620, 920, 280, (240, 240, 236))
        person(dr, 1440, 920, 280, (60, 90, 140), hijab=(250, 246, 240))
    return texture_overlay(img.convert("RGB"), 1600 + KEYS.index(key), 6, 0.05)

def lapak_props(key, d, v):
    n = 1024; img = Image.new("RGB", (n, n), (246, 243, 238)); dr = ImageDraw.Draw(img)
    text_c(dr, n//2, 26, d["name"] + " — PERLENGKAPAN", fit_font(dr, d["name"] + " — PERLENGKAPAN", 920, 46), d["dark"])
    cell_w, cell_h = n//4, (n-110)//3
    palette = [(d["main"], d["accent"]), (v["alt"], (255,255,255)), (d["dark"], d["accent"]),
               ((200,80,60), (255,226,170))]
    for i, (label, ic) in enumerate(d and v["props"]):
        cx = (i % 4) * cell_w + cell_w//2; cy = 110 + (i//4) * cell_h + cell_h//2
        dr.rounded_rectangle([cx-cell_w//2+14, cy-cell_h//2+12, cx+cell_w//2-14, cy+cell_h//2-12], 26,
                             fill=(255, 255, 255), outline=d["main"], width=5)
        c1, c2 = palette[i % 4]
        icon(dr, ic, cx, cy-26, 62, c1, c2)
        text_c(dr, cx, cy+62, label, fit_font(dr, label, cell_w-36, 34), d["dark"])
    return texture_overlay(img, 1700 + KEYS.index(key), 5, 0.04)

def lapak_signage2(key, d, v):
    W, H = 2048, 512
    img = vgrad(W, H, v["alt"], tuple(max(0, c-52) for c in v["alt"])); dr = ImageDraw.Draw(img)
    for i in range(10):
        x = i * 240 - 160
        dr.polygon([(x, H), (x+110, H), (x+300, 0), (x+190, 0)],
                   fill=tuple(min(255, c+20) for c in v["alt"]))
    dr.rectangle([0, 0, W, 24], fill=d["accent"]); dr.rectangle([0, H-24, W, H], fill=d["accent"])
    # big P parking badge
    dr.rounded_rectangle([70, 66, 446, 446], 48, fill=(24, 84, 180), outline=(255,255,255), width=12)
    dr.text((258, 92), "P", font=font(300), fill=(255, 255, 255), anchor="ma")
    big, sub, small = v["sign2"]
    dr.text((520, 84), big, font=fit_font(dr, big, 1160, 150), fill=(255,255,255),
            stroke_width=3, stroke_fill=d["dark"])
    dr.text((528, 258), sub, font=fit_font(dr, sub, 1400, 84), fill=d["accent"])
    dr.rounded_rectangle([528, 368, 528+dr.textlength(small, font=font(56))+64, 452], 20, fill=d["dark"])
    dr.text((560, 384), small, font=font(56), fill=(255, 255, 255))
    # arrow
    dr.polygon([(1830, 196), (1980, 256), (1830, 316), (1830, 276), (1720, 276),
                (1720, 236), (1830, 236)], fill=(255, 255, 255))
    return texture_overlay(img, 1800 + KEYS.index(key), 6, 0.06)

def lapak_poster3(key, d, v):
    title, items = v["poster3"]
    img = v3.lapak_poster(key, dict(d, main=v["alt"]), (title, items), 1900 + KEYS.index(key))
    dr = ImageDraw.Draw(img)
    dr.polygon([(0, 1536), (250, 1536), (0, 1286)], fill=d["accent"])
    dr.text((26, 1436), "BARU!", font=font(52), fill=d["dark"])
    return img

def lapak_banner2(key, d, v):
    W, H = 2048, 512
    img = vgrad(W, H, d["dark"], tuple(max(0, c-30) for c in d["dark"])); dr = ImageDraw.Draw(img)
    for x in range(0, W, 128):  # bunting triangles
        dr.polygon([(x, 0), (x+128, 0), (x+64, 92)],
                   fill=[d["accent"], v["alt"], (255,255,255), d["main"]][(x//128) % 4])
        dr.polygon([(x, H), (x+128, H), (x+64, H-92)],
                   fill=[v["alt"], d["accent"], d["main"], (255,255,255)][(x//128) % 4])
    text_c(dr, W//2, 128, d["name"], fit_font(dr, d["name"], 1700, 104), (255, 255, 255))
    text_c(dr, W//2, 268, v["banner2"], fit_font(dr, v["banner2"], 1560, 66), d["accent"])
    for cx in (96, W-96):
        icon(dr, d["icon"], cx, 256, 56, d["accent"], (255, 255, 255))
    return texture_overlay(img, 2000 + KEYS.index(key), 7, 0.07)

def lapak_accent2(key, d, v):
    n = 1024; X, Y = grids(n); rng = np.random.default_rng(2100 + KEYS.index(key))
    idx = KEYS.index(key)
    if idx % 3 == 0:      # interlocking arches / scallops
        cx = (X*6) % 1; cy = (Y*6) % 1
        dist = np.sqrt((cx-.5)**2 + (cy-.5)**2)
        ring = (np.floor(dist*7) % 2).astype(np.float32)
        col = mix(d["light"], v["alt"], ring * 0.75)
        col = mix(col, d["accent"], smooth(dist, 0.10, 0.05))
        col = mix(col, d["main"], smooth(np.abs(dist-0.42), 0.035, 0.015))
    elif idx % 3 == 1:    # diagonal woven stripes + diamonds
        s = ((X + Y) * 7) % 1
        band = (np.floor((X+Y)*7) % 3)
        col = np.zeros((n, n, 3), np.float32)
        for k, c in enumerate([d["main"], v["alt"], d["light"]]):
            col = mix(col, c, (band == k).astype(np.float32))
        dia = (np.abs((X*8) % 1-.5) + np.abs((Y*8) % 1-.5) < 0.20).astype(np.float32)
        col = mix(col, d["accent"], dia * 0.9)
        col = shade(col, 0.92 + 0.16 * s)
    else:                 # batik-ish dots & waves
        wave = 0.5 + 0.5*np.sin((X*3 + Y*6 + 0.6*np.sin(X*12)) * 2*np.pi)
        col = mix(d["main"], v["alt"], smooth(wave, 0.35, 0.75))
        cx = (X*8) % 1; cy = (Y*8) % 1
        dot = smooth(np.sqrt((cx-.5)**2 + (cy-.5)**2), 0.13, 0.07)
        col = mix(col, d["accent"], dot)
        col = mix(col, (255,255,255), smooth(np.sqrt((cx-.5)**2+(cy-.5)**2), 0.05, 0.02))
    col = shade(col, 0.90 + 0.20 * fbm(n, 44, 3, rng))
    return texture_overlay(to_img(col), 2200 + idx, 6, 0.05)

def gen_lapak():
    total = 0
    for key in KEYS:
        d, v = LAPAK[key], V4[key]
        out = os.path.join(ASSETS, "lapak", key)
        jobs = [("facade2.jpg", lapak_facade2(key, d, v)),
                ("interior.jpg", lapak_interior(key, d, v)),
                ("props.jpg", lapak_props(key, d, v)),
                ("signage2.jpg", lapak_signage2(key, d, v)),
                ("poster3.jpg", lapak_poster3(key, d, v)),
                ("banner2.jpg", lapak_banner2(key, d, v)),
                ("accent2.jpg", lapak_accent2(key, d, v))]
        for name, img in jobs:
            total += save(img, os.path.join(out, name), 85)
        print(f"  lapak {key} done", flush=True)
    return total

# ---------------------------------------------------------------- decals v4
def weave(col, n, strength=0.09):
    X, Y = grids(n)
    w = 0.5 + 0.5*np.sin(X*n*1.4)*np.sin(Y*n*1.4)
    return shade(col, 1-strength + 2*strength*w)

def outfit_batik2(n=1024):  # mega-mendung style layered waves
    rng = np.random.default_rng(3101); X, Y = grids(n)
    col = mix((24, 62, 128), (40, 96, 168), fbm(n, 5, 4, rng))
    for k, (c, ph) in enumerate([((90,170,230),0.0),((160,214,248),0.35),
                                 ((240,248,255),0.7),((52,120,196),1.05)]):
        wave = np.sin((Y*4.5 + ph + 0.22*np.sin(X*2*np.pi*3 + ph*4)) * 2*np.pi)
        band = smooth(wave, 0.55, 0.85) * (1 - smooth(wave, 0.93, 1.0))
        col = mix(col, c, band * 0.9)
    dots = smooth(np.sqrt(((X*10)%1-.5)**2 + ((Y*10)%1-.5)**2), 0.07, 0.03)
    col = mix(col, (250, 220, 150), dots * 0.8)
    return texture_overlay(to_img(weave(col, n)), 3101, 5, 0.04)

def outfit_stripe2(n=1024):
    rng = np.random.default_rng(3102); X, Y = grids(n)
    cols = [(238,236,228),(24,120,110),(238,236,228),(245,150,40),(36,44,72),(245,150,40)]
    widths = [3,2,1,1,2,1]; total_w = sum(widths)
    pos = (X * 4) % 1; col = np.zeros((n, n, 3), np.float32); acc = 0
    for c, w in zip(cols, widths):
        m = ((pos >= acc/total_w) & (pos < (acc+w)/total_w)).astype(np.float32)
        col = mix(col, c, m); acc += w
    col = shade(col, 0.94 + 0.12 * fbm(n, 30, 3, rng))
    return texture_overlay(to_img(weave(col, n)), 3102, 5, 0.04)

def outfit_floral2(n=1024):
    rng = np.random.default_rng(3103); X, Y = grids(n)
    col = mix((250, 240, 222), (244, 226, 200), fbm(n, 6, 3, rng))
    img = to_img(col); dr = ImageDraw.Draw(img)
    for gy in range(4):
        for gx in range(4):
            cx = gx*256 + 128 + (64 if gy % 2 else -30); cy = gy*256 + 128
            for a in range(0, 360, 45):  # leaves
                ex, ey = cx + 92*math.cos(math.radians(a+20)), cy + 92*math.sin(math.radians(a+20))
                dr.ellipse([ex-34, ey-16, ex+34, ey+16], fill=(92, 160, 92))
            petal = [(232,110,150),(245,160,60),(170,110,210),(220,80,80)][(gx+gy) % 4]
            for a in range(0, 360, 60):
                ex, ey = cx + 52*math.cos(math.radians(a)), cy + 52*math.sin(math.radians(a))
                dr.ellipse([ex-44, ey-44, ex+44, ey+44], fill=petal)
            dr.ellipse([cx-34, cy-34, cx+34, cy+34], fill=(252, 214, 90))
            for _ in range(10):
                dx, dy = rng.integers(-20, 21), rng.integers(-20, 21)
                dr.ellipse([cx+dx-4, cy+dy-4, cx+dx+4, cy+dy+4], fill=(196, 130, 40))
    return texture_overlay(img, 3103, 5, 0.04)

def helmet_generic(n, base_fn, stripe, accent, text, seed):
    X, Y = grids(n); col = base_fn(X, Y)
    band = smooth(np.abs(Y-0.62), 0.10, 0.07)
    col = mix(col, stripe, band * 0.95)
    col = mix(col, accent, smooth(np.abs(Y-0.50), 0.025, 0.012))
    img = to_img(col); dr = ImageDraw.Draw(img)
    # visor shading top, vents
    dr.pieslice([-200, -660, n+200, 300], 0, 180, fill=(20, 24, 32))
    dr.polygon([(120, 300), (420, 210), (560, 210), (300, 330)], fill=(120, 180, 220))
    for i in range(5):
        dr.rounded_rectangle([640+i*66, 250, 686+i*66, 300], 12, fill=(30, 32, 38))
    text_c(dr, n//2, 660, text, fit_font(dr, text, 860, 96), (255,255,255),
           stroke=3, stroke_fill=(24,24,28))
    icon(dr, "star", 140, 820, 62, accent, accent); icon(dr, "star", n-140, 820, 62, accent, accent)
    return texture_overlay(img, seed, 5, 0.04)

def helmet_carbon(n=1024):
    def base(X, Y):
        cx = np.floor(X*64).astype(int); cy = np.floor(Y*64).astype(int)
        chk = ((cx + cy) % 2).astype(np.float32)
        weave_hi = 0.5 + 0.5*np.sin((X+Y)*64*2*np.pi)
        col = mix((26, 28, 34), (74, 80, 92), chk * 0.8 + weave_hi * 0.25)
        return shade(col, 0.88 + 0.24*np.sin(X*np.pi))
    return helmet_generic(n, base, (220, 44, 52), (250, 200, 60), "AMAN DI JALAN", 3104)

def helmet_pink(n=1024):
    rng = np.random.default_rng(3105)
    def base(X, Y):
        col = mix((244, 150, 190), (250, 196, 220), fbm(n, 5, 3, rng))
        dots = smooth(np.sqrt(((X*9)%1-.5)**2 + ((Y*9)%1-.5)**2), 0.09, 0.04)
        col = mix(col, (255, 248, 252), dots * 0.85)
        return col
    return helmet_generic(n, base, (255, 248, 252), (214, 64, 130), "PELAN-PELAN AJA", 3105)

def livery(w, h, base, c1, c2, text, sub, seed, style="swoosh"):
    img = vgrad(w, h, base, tuple(max(0, c-36) for c in base)); dr = ImageDraw.Draw(img)
    if style == "swoosh":
        dr.polygon([(0, h), (w*0.55, h), (w, h*0.30), (w, h)], fill=c1)
        dr.polygon([(0, h), (w*0.42, h), (w*0.92, h*0.30), (w*0.80, h*0.30), (w*0.34, h)], fill=c2)
    elif style == "checker":
        s = 64
        for yy in range(h-s*2, h, s):
            for xx in range(0, w, s):
                if ((xx//s) + (yy//s)) % 2 == 0:
                    dr.rectangle([xx, yy, xx+s, yy+s], fill=c1)
        dr.rectangle([0, 0, w, 54], fill=c1)
    else:  # angkot stripe + route band
        dr.rectangle([0, int(h*0.58), w, int(h*0.78)], fill=c1)
        dr.rectangle([0, int(h*0.78), w, int(h*0.86)], fill=c2)
        for x in range(60, w, 260):
            dr.ellipse([x, int(h*0.60), x+90, int(h*0.76)], fill=(255,255,255))
    dr.text((90, 70), text, font=fit_font(dr, text, 1500, 150), fill=(255,255,255),
            stroke_width=3, stroke_fill=(30,30,34))
    dr.text((96, 224 if style == "angkot" else 248), sub, font=fit_font(dr, sub, 1400, 64 if style == "angkot" else 72), fill=c2 if style != "angkot" else (255,255,255))
    icon(dr, "star", w-190, 150, 86, c2, (255,255,255))
    return texture_overlay(img, seed, 6, 0.05)

def face_atlas2(n=1024):
    img = Image.new("RGB", (n, n), (232, 238, 242)); dr = ImageDraw.Draw(img)
    skins = [(244,200,160),(226,172,128),(196,138,96),(158,102,68)]
    cell = n//4
    for r in range(4):
        for c in range(4):
            i = r*4+c; cx, cy = c*cell+cell//2, r*cell+cell//2
            dr.rounded_rectangle([cx-116, cy-116, cx+116, cy+116], 30,
                                 fill=[(252,240,224),(232,244,252),(240,252,238),(252,238,240)][i % 4])
            skin = skins[(i*3) % 4]
            dr.ellipse([cx-72, cy-90, cx+72, cy+94], fill=skin)
            style = i % 5
            if style == 0:
                dr.pieslice([cx-76, cy-102, cx+76, cy+34], 180, 360, fill=(28,24,22))
            elif style == 1:
                dr.ellipse([cx-92, cy-110, cx+92, cy+118], outline=[(200,80,110),(70,130,190),(90,170,120)][i % 3], width=32)
            elif style == 2:  # peci / cap
                dr.rounded_rectangle([cx-74, cy-112, cx+74, cy-52], 18, fill=(30,30,36))
            elif style == 3:  # long hair
                dr.pieslice([cx-84, cy-106, cx+84, cy+60], 180, 360, fill=(52,36,24))
                dr.rectangle([cx-84, cy-30, cx-56, cy+104], fill=(52,36,24))
                dr.rectangle([cx+56, cy-30, cx+84, cy+104], fill=(52,36,24))
            else:             # bald + beard
                dr.pieslice([cx-66, cy+8, cx+66, cy+110], 0, 180, fill=(70,64,60))
            expr = i % 4
            for ex in (-30, 30):
                if expr == 3:  # happy closed eyes
                    dr.arc([cx+ex-14, cy-22, cx+ex+14, cy+6], 180, 360, fill=(28,22,20), width=6)
                else:
                    dr.ellipse([cx+ex-8, cy-16, cx+ex+8, cy+6], fill=(28,22,20))
                brow_y = cy-34 if expr != 1 else cy-26
                dr.line([cx+ex-16, brow_y + (6 if expr == 1 and ex < 0 else 0),
                         cx+ex+16, brow_y + (6 if expr == 1 and ex > 0 else 0)],
                        fill=(40,32,26), width=6)
            dr.line([cx, cy+4, cx-5, cy+28], fill=tuple(max(0, s-48) for s in skin), width=5)
            if expr == 0:
                dr.arc([cx-28, cy+24, cx+28, cy+70], 15, 165, fill=(150,70,60), width=7)
            elif expr == 1:   # annoyed flat
                dr.line([cx-22, cy+52, cx+22, cy+48], fill=(140,66,56), width=7)
            elif expr == 2:   # surprised O
                dr.ellipse([cx-14, cy+38, cx+14, cy+72], fill=(140,62,54))
            else:             # big grin
                dr.pieslice([cx-32, cy+26, cx+32, cy+80], 0, 180, fill=(150,70,60))
                dr.rectangle([cx-28, cy+40, cx+28, cy+52], fill=(255,255,255))
            for bx in (-52, 52):
                dr.ellipse([cx+bx-14, cy+18, cx+bx+14, cy+40], fill=(244,160,150))
            if i % 6 == 4:
                for ex in (-30, 30):
                    dr.ellipse([cx+ex-30, cy-28, cx+ex+30, cy+20], outline=(36,36,40), width=6)
                dr.line([cx-2, cy-10, cx+2, cy-10], fill=(36,36,40), width=6)
    return texture_overlay(img, 3106, 4, 0.03)

def hair_atlas(n=1024):
    img = Image.new("RGB", (n, n), (240, 234, 226)); dr = ImageDraw.Draw(img)
    cell = n//4; hairs = [(28,24,22),(58,40,26),(110,78,48),(150,150,156)]
    for r in range(4):
        for c in range(4):
            i = r*4+c; cx, cy = c*cell+cell//2, r*cell+cell//2
            dr.rounded_rectangle([cx-116, cy-116, cx+116, cy+116], 30, fill=(252,250,246),
                                 outline=(214,208,198), width=4)
            dr.ellipse([cx-62, cy-66, cx+62, cy+96], fill=(232,186,146))  # head form
            hair = hairs[(i + r) % 4]; style = (i + r*3) % 8
            if style == 0:    # buzz
                dr.pieslice([cx-64, cy-72, cx+64, cy+22], 180, 360, fill=hair)
            elif style == 1:  # side part
                dr.pieslice([cx-70, cy-80, cx+70, cy+34], 180, 360, fill=hair)
                dr.polygon([(cx-70, cy-30), (cx+30, cy-74), (cx+70, cy-30), (cx, cy-44)], fill=hair)
            elif style == 2:  # spiky
                for k in range(7):
                    x = cx-60+k*20
                    dr.polygon([(x, cy-44), (x+12, cy-108), (x+24, cy-44)], fill=hair)
            elif style == 3:  # long straight
                dr.pieslice([cx-72, cy-82, cx+72, cy+40], 180, 360, fill=hair)
                dr.rectangle([cx-72, cy-34, cx-44, cy+112], fill=hair)
                dr.rectangle([cx+44, cy-34, cx+72, cy+112], fill=hair)
            elif style == 4:  # bun
                dr.pieslice([cx-66, cy-76, cx+66, cy+28], 180, 360, fill=hair)
                dr.ellipse([cx-30, cy-122, cx+30, cy-70], fill=hair)
            elif style == 5:  # curly afro-ish
                rng = np.random.default_rng(i)
                for _ in range(26):
                    a = rng.uniform(math.pi, 2*math.pi); rr = rng.uniform(38, 68)
                    ex, ey = cx+rr*math.cos(a), cy-18+rr*math.sin(a)*0.9
                    dr.ellipse([ex-22, ey-22, ex+22, ey+22], fill=hair)
            elif style == 6:  # hijab colours
                hc = [(200,80,110),(70,130,190),(90,170,120),(240,190,80)][i % 4]
                dr.ellipse([cx-84, cy-92, cx+84, cy+112], fill=hc)
                dr.ellipse([cx-54, cy-62, cx+54, cy+84], fill=(232,186,146))
            else:             # cap backwards
                dr.pieslice([cx-68, cy-78, cx+68, cy+26], 180, 360, fill=(200,60,55))
                dr.ellipse([cx-118, cy-52, cx-40, cy-22], fill=(160,40,40))
            for ex in (-24, 24):
                dr.ellipse([cx+ex-6, cy+2, cx+ex+6, cy+18], fill=(28,22,20))
            dr.arc([cx-22, cy+34, cx+22, cy+72], 15, 165, fill=(150,70,60), width=6)
    return texture_overlay(img, 3107, 4, 0.03)

def accessory_atlas2(n=1024):
    img = Image.new("RGB", (n, n), (244, 246, 248)); dr = ImageDraw.Draw(img)
    cell = n//4
    labels = ["Kacamata","Topi","Tas Selempang","Jam Tangan","Masker","Payung","Botol Minum","Dompet",
              "Sarung Tangan","Syal","Anting","Kalung","Ikat Pinggang","Sepatu","Sandal","Kunci Motor"]
    for i, label in enumerate(labels):
        cx = (i % 4)*cell + cell//2; cy = (i//4)*cell + cell//2
        dr.rounded_rectangle([cx-114, cy-114, cx+114, cy+114], 28, fill=(255,255,255),
                             outline=(208,212,218), width=4)
        c = [(200,60,55),(40,110,190),(60,160,90),(240,160,40)][i % 4]
        if i == 0:
            for ex in (-48, 48):
                dr.rounded_rectangle([cx+ex-44, cy-56, cx+ex+44, cy+8], 16, outline=(30,30,36), width=9)
                dr.polygon([(cx+ex-36, cy+2), (cx+ex+4, cy-50), (cx+ex+26, cy-50), (cx+ex-14, cy+2)],
                           fill=(170,215,240))
            dr.line([cx-6, cy-34, cx+6, cy-34], fill=(30,30,36), width=8)
        elif i == 1:
            dr.pieslice([cx-78, cy-84, cx+78, cy+36], 180, 360, fill=c)
            dr.ellipse([cx-104, cy-34, cx+104, cy+2], fill=tuple(max(0, v-40) for v in c))
            icon(dr, "star", cx, cy-44, 26, (255,255,255), (255,255,255))
        elif i == 2:
            dr.rounded_rectangle([cx-66, cy-30, cx+66, cy+62], 20, fill=c)
            dr.line([cx-66, cy-24, cx+44, cy-96], fill=(52,46,40), width=13)
            dr.rectangle([cx-66, cy+2, cx+66, cy+22], fill=(255,255,255))
        elif i == 3:
            dr.rectangle([cx-20, cy-96, cx+20, cy+66], fill=(52,46,40))
            dr.ellipse([cx-56, cy-62, cx+56, cy+50], fill=(250,248,242), outline=c, width=10)
            dr.line([cx, cy-6, cx, cy-44], fill=(30,30,36), width=7)
            dr.line([cx, cy-6, cx+30, cy+10], fill=(30,30,36), width=7)
        elif i == 4:
            dr.rounded_rectangle([cx-80, cy-52, cx+80, cy+42], 30, fill=(170,220,235))
            for yy in (-28, -4, 20):
                dr.line([cx-70, cy+yy, cx+70, cy+yy], fill=(120,190,215), width=6)
            dr.arc([cx-118, cy-52, cx-58, cy+42], 90, 270, fill=(120,190,215), width=6)
            dr.arc([cx+58, cy-52, cx+118, cy+42], 270, 90, fill=(120,190,215), width=6)
        elif i == 5:
            dr.pieslice([cx-96, cy-110, cx+96, cy+60], 180, 360, fill=c)
            for a in range(180, 361, 36):
                dr.line([cx, cy-24, cx+96*math.cos(math.radians(a)), cy-24+85*math.sin(math.radians(a))],
                        fill=(255,255,255), width=5)
            dr.line([cx, cy-24, cx, cy+58], fill=(70,60,50), width=8)
            dr.arc([cx-4, cy+34, cx+44, cy+82], 0, 180, fill=(70,60,50), width=8)
        elif i == 6:
            icon(dr, "bottle", cx, cy-16, 72, c, (255,255,255))
        elif i == 7:
            dr.rounded_rectangle([cx-84, cy-52, cx+84, cy+48], 18, fill=(120,78,48))
            dr.rectangle([cx+18, cy-20, cx+84, cy+20], fill=(96,60,36))
            dr.ellipse([cx+52, cy-10, cx+72, cy+10], fill=(240,200,90))
            dr.rectangle([cx-60, cy-76, cx+40, cy-40], fill=(120,190,120))
        elif i == 8:
            for dx in (-44, 44):
                dr.rounded_rectangle([cx+dx-34, cy-40, cx+dx+34, cy+58], 26, fill=c)
                dr.ellipse([cx+dx+(18 if dx < 0 else -52), cy-16, cx+dx+(52 if dx < 0 else -18), cy+22], fill=c)
                dr.rectangle([cx+dx-34, cy+40, cx+dx+34, cy+62], fill=(52,46,40))
        elif i == 9:
            dr.arc([cx-62, cy-96, cx+62, cy+20], 0, 180, fill=c, width=30)
            dr.rectangle([cx+18, cy-28, cx+66, cy+72], fill=c)
            for yy in range(0, 70, 18):
                dr.line([cx+18, cy+yy, cx+66, cy+yy], fill=(255,255,255), width=5)
        elif i == 10:
            for dx in (-46, 46):
                dr.ellipse([cx+dx-34, cy-70, cx+dx+34, cy+40], outline=(240,190,70), width=12)
                dr.ellipse([cx+dx-10, cy-88, cx+dx+10, cy-68], fill=(240,190,70))
        elif i == 11:
            dr.arc([cx-76, cy-96, cx+76, cy+56], 20, 160, fill=(240,190,70), width=8)
            icon(dr, "star", cx, cy+34, 36, (240,190,70), (240,190,70))
        elif i == 12:
            dr.rectangle([cx-96, cy-26, cx+96, cy+26], fill=(70,48,32))
            dr.rounded_rectangle([cx-34, cy-36, cx+34, cy+36], 10, outline=(220,190,110), width=11)
            for dx in range(-80, 90, 32):
                dr.ellipse([cx+dx-5, cy-5, cx+dx+5, cy+5], fill=(40,28,20))
        elif i == 13:
            dr.polygon([(cx-92, cy+40), (cx-60, cy-34), (cx+8, cy-6), (cx+92, cy+18),
                        (cx+92, cy+46)], fill=c)
            dr.rectangle([cx-92, cy+40, cx+92, cy+62], fill=(250,248,242))
            for k in range(4):
                dr.line([cx-44+k*26, cy-22+k*6, cx-26+k*26, cy+2+k*6], fill=(255,255,255), width=7)
        elif i == 14:
            dr.ellipse([cx-44, cy-78, cx+44, cy+72], fill=c)
            dr.polygon([(cx, cy-40), (cx-40, cy+6), (cx-14, cy+16), (cx, cy-14),
                        (cx+14, cy+16), (cx+40, cy+6)], fill=(250,240,220))
        else:
            dr.ellipse([cx-70, cy-80, cx+2, cy-8], outline=(150,156,164), width=11)
            dr.polygon([(cx-8, cy-28), (cx+76, cy+40), (cx+54, cy+62), (cx-24, cy-2)], fill=(196,202,210))
            dr.rectangle([cx+40, cy+18, cx+76, cy+40], fill=(150,156,164))
            dr.rectangle([cx-96, cy+34, cx-30, cy+66], fill=(220,60,55))
            text_c(dr, cx-63, cy+40, "MOTOR", font(20), (255,255,255))
        text_c(dr, cx, cy+76, label, fit_font(dr, label, 200, 32), (52,56,64))
    return texture_overlay(img, 3108, 4, 0.03)

def signs_atlas(n=1024):
    img = Image.new("RGB", (n, n), (238, 240, 242)); dr = ImageDraw.Draw(img)
    cell = n//4
    def cellbg(i):
        cx = (i % 4)*cell + cell//2; cy = (i//4)*cell + cell//2
        dr.rounded_rectangle([cx-116, cy-116, cx+116, cy+116], 24, fill=(255,255,255),
                             outline=(200,206,212), width=4)
        return cx, cy
    # 0 P parkir, 1 dilarang parkir, 2 dilarang berhenti, 3 hati-hati
    cx, cy = cellbg(0); dr.rounded_rectangle([cx-78, cy-96, cx+78, cy+96], 22, fill=(24,84,180))
    dr.text((cx, cy-84), "P", font=font(150), fill=(255,255,255), anchor="ma")
    cx, cy = cellbg(1); dr.ellipse([cx-84, cy-84, cx+84, cy+84], fill=(24,84,180), outline=(210,40,40), width=18)
    dr.line([cx-60, cy+60, cx+60, cy-60], fill=(210,40,40), width=18)
    cx, cy = cellbg(2); dr.ellipse([cx-84, cy-84, cx+84, cy+84], fill=(210,40,40), outline=(255,255,255), width=6)
    dr.line([cx-58, cy-58, cx+58, cy+58], fill=(24,60,160), width=20)
    dr.line([cx-58, cy+58, cx+58, cy-58], fill=(24,60,160), width=20)
    cx, cy = cellbg(3); dr.polygon([(cx, cy-92), (cx+88, cy+72), (cx-88, cy+72)], fill=(250,210,50),
                                   outline=(30,30,34))
    dr.text((cx, cy-38), "!", font=font(110), fill=(30,30,34), anchor="ma")
    # 4 rambu arah, 5 batas kecepatan, 6 zebra, 7 lampu
    cx, cy = cellbg(4); dr.rounded_rectangle([cx-104, cy-58, cx+104, cy+58], 16, fill=(24,120,80))
    text_c(dr, cx, cy-46, "PASAR >", font(42), (255,255,255))
    text_c(dr, cx, cy+8, "< KAMPUS", font(42), (255,255,255))
    cx, cy = cellbg(5); dr.ellipse([cx-84, cy-84, cx+84, cy+84], fill=(255,255,255), outline=(210,40,40), width=18)
    dr.text((cx, cy-52), "30", font=font(96), fill=(30,30,34), anchor="ma")
    cx, cy = cellbg(6)
    for k in range(5):
        dr.polygon([(cx-96+k*44, cy+84), (cx-72+k*44, cy+84), (cx-52+k*36, cy-84), (cx-76+k*36, cy-84)],
                   fill=(52,56,64) if k % 2 else (250,250,248))
    cx, cy = cellbg(7); dr.rounded_rectangle([cx-44, cy-104, cx+44, cy+104], 20, fill=(34,36,42))
    for yy, cc in [(-66,(220,50,50)),(0,(250,200,50)),(66,(60,200,90))]:
        dr.ellipse([cx-28, cy+yy-28, cx+28, cy+yy+28], fill=cc)
    # 8-11 plates
    plates = [("B 1234 ABC", (24,24,28), (255,255,255)), ("F 5678 DE", (24,24,28), (255,255,255)),
              ("D 9012 FG", (250,220,60), (24,24,28)), ("B 3456 HIJ", (240,240,240), (24,24,28))]
    for j, (txt, bg, fg) in enumerate(plates):
        cx, cy = cellbg(8+j)
        dr.rounded_rectangle([cx-108, cy-52, cx+108, cy+52], 14, fill=bg, outline=fg, width=5)
        text_c(dr, cx, cy-34, txt, fit_font(dr, txt, 196, 56), fg)
        text_c(dr, cx, cy+24, "12 • 28", font(30), fg)
    # 12 tarif, 13 keluar, 14 masuk, 15 awas
    cx, cy = cellbg(12); dr.rounded_rectangle([cx-104, cy-92, cx+104, cy+92], 16, fill=(250,248,240),
                                              outline=(24,84,180), width=7)
    text_c(dr, cx, cy-80, "TARIF", font(48), (24,84,180))
    text_c(dr, cx, cy-24, "MOTOR 2RB", font(34), (30,30,34))
    text_c(dr, cx, cy+28, "MOBIL 5RB", font(34), (30,30,34))
    for j, (txt, bg) in enumerate([("KELUAR >", (210,60,50)), ("< MASUK", (24,140,80))]):
        cx, cy = cellbg(13+j); dr.rounded_rectangle([cx-108, cy-56, cx+108, cy+56], 16, fill=bg)
        text_c(dr, cx, cy-34, txt, fit_font(dr, txt, 200, 58), (255,255,255))
    cx, cy = cellbg(15); dr.polygon([(cx, cy-92), (cx+88, cy+72), (cx-88, cy+72)], fill=(250,210,50),
                                    outline=(30,30,34))
    motorbike(dr, cx, cy+52, 130, (30,30,34))
    return texture_overlay(img, 3109, 4, 0.03)

def stickers2(n=1024):
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
    items = [("PARKIR RAPI", (24,84,180)), ("JANGAN LUPA KARCIS", (210,60,50)),
             ("VIP LEWAT", (150,90,190)), ("HUJAN? SANTAI", (24,140,160)),
             ("TIP SEIKHLASNYA", (240,150,40)), ("MOTOR AMAN", (24,140,80)),
             ("GESER DIKIT", (200,80,110)), ("TERIMA KASIH", (70,80,160))]
    for i, (txt, c) in enumerate(items):
        cx = (i % 2)*512 + 256; cy = (i//2)*256 + 128
        if i % 3 == 2:
            dr.ellipse([cx-232, cy-104, cx+232, cy+104], fill=c+(255,), outline=(255,255,255,255), width=10)
        else:
            dr.rounded_rectangle([cx-232, cy-88, cx+232, cy+88], 44, fill=c+(255,),
                                 outline=(255,255,255,255), width=10)
        icon(dr, "star", cx-168, cy-58, 30, (255,230,120,255), (255,230,120,255))
        f = fit_font(dr, txt, 420, 76)
        dr.text((cx, cy), txt, font=f, fill=(255,255,255,255), anchor="mm",
                stroke_width=2, stroke_fill=(0,0,0,90))
    return img

def gen_decals():
    out = os.path.join(ASSETS, "decals"); total = 0
    jobs = [
        ("outfit_batik2.jpg", outfit_batik2()),
        ("outfit_stripe2.jpg", outfit_stripe2()),
        ("outfit_floral2.jpg", outfit_floral2()),
        ("helmet_carbon.jpg", helmet_carbon()),
        ("helmet_pink.jpg", helmet_pink()),
        ("livery_delivery.jpg", livery(2048, 512, (24,150,90), (250,200,50), (255,255,255),
                                        "ANTAR KILAT", "Paket Aman • Sampai Hari Ini", 3110, "swoosh")),
        ("livery_taxi2.jpg", livery(2048, 512, (36,44,64), (250,200,50), (250,220,120),
                                     "TAKSI KOTA 24 JAM", "Argo Jelas • Sopir Ramah", 3111, "checker")),
        ("livery_angkot.jpg", livery(2048, 512, (40,140,80), (250,220,80), (220,60,50),
                                      "ANGKOT JURUSAN PASAR", "Pasar — Kampus — Terminal", 3112, "angkot")),
        ("face_atlas2.jpg", face_atlas2()),
        ("hair_atlas.jpg", hair_atlas()),
        ("accessory_atlas2.jpg", accessory_atlas2()),
        ("signs_atlas.jpg", signs_atlas()),
        ("stickers2.png", stickers2()),
    ]
    for name, img in jobs:
        total += save(img, os.path.join(out, name), 86)
    print(f"  decals {len(jobs)} files done", flush=True)
    return total

# ---------------------------------------------------------------- art v4
# Illustrated scenes (not HUD screenshots): skyline, road perspective,
# parked rows, kang parkir hero, per-place signage, weather/time variants.
SCENES = {
 # name: (lapak key or None, sky top, sky bot, night, rain, title, subtitle, hero_scale)
 "loading":  ("martbiru", (70,150,220), (210,238,250), False, False,
              "KANG PARKIR SIMULATOR", "Edisi v4 — enam lapak, sejuta cerita"),
 "intro1":   ("warkop", (250,170,110), (252,226,190), False, False,
              "PAGI PERTAMA", "Rompi oranye, peluit baru, semangat baru"),
 "intro2":   ("pasar", (150,205,240), (240,246,226), False, False,
              "PASAR SUDAH RAMAI", "Motor datang silih berganti sejak subuh"),
 "intro3":   ("kampus", (110,180,240), (224,242,252), False, False,
              "JAM KULIAH DIMULAI", "Ratusan motor mencari tempatnya"),
 "intro4":   ("masjid", (250,150,100), (130,95,155), True, False,
              "MAGRIB TENANG", "Parkir rapi, hati pun ikut rapi"),
 "gallery1": ("martmerah", (90,70,130), (245,155,110), True, False,
              "PROMO AKHIR PEKAN", "Antrean kasir sampai ke parkiran"),
 "gallery2": ("warkop", (16,22,56), (54,46,92), True, False,
              "BEGADANG DI WARKOP", "Kopi tubruk dan cerita tanpa habis"),
 "gallery3": ("pasar", (120,140,170), (200,212,224), False, True,
              "HUJAN DI PASAR PAGI", "Payung, genangan, dan tetap tertib"),
 "gallery4": ("kampus", (250,180,120), (252,232,200), False, False,
              "WISUDA!", "Toga, bunga, dan parkiran penuh"),
 "gallery5": ("martbiru", (30,40,90), (90,90,150), True, True,
              "SHIFT MALAM HUJAN", "Jas hujan kuning jadi seragam perang"),
 "gallery6": (None, (240,120,90), (252,210,160), False, False,
              "JAM PULANG KERJA", "Klakson bersahutan, kang parkir sigap"),
 "gallery7": (None, (80,170,230), (220,244,252), False, False,
              "TAMU VIP DATANG", "Karpet merah versi parkiran"),
 "gallery8": ("masjid", (60,90,160), (240,190,150), True, False,
              "MALAM TAKBIRAN", "Lampu warna-warni di sepanjang jalan"),
}

def art_scene(name, cfg, seed):
    key, top, bot, night, rain, title, sub = cfg
    W, H = 1920, 1080
    img = sky_with(None, top, bot, seed, night=(night and top[0] < 80), size=(W, H))
    dr = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(seed)
    if not night and not rain:
        dr.ellipse([1560, 70, 1740, 250], fill=(255, 236, 160))
        dr.ellipse([1596, 106, 1704, 214], fill=(255, 248, 200))
    # far skyline with lit windows
    for i in range(10):
        x = i*205 + int(rng.integers(-30, 30)); hh = int(rng.integers(200, 430))
        base_c = tuple(max(0, c-46) for c in top) if not night else (36, 42, 74)
        dr.rectangle([x, 640-hh, x+180, 640], fill=base_c)
        dr.polygon([(x-8, 640-hh), (x+188, 640-hh), (x+90, 640-hh-52)], fill=tuple(max(0, c-70) for c in base_c))
        for wy in range(640-hh+30, 610, 52):
            for wx in range(x+24, x+160, 48):
                if rng.random() < 0.6:
                    dr.rectangle([wx, wy, wx+26, wy+32],
                                 fill=(255,226,150) if night else (214,232,244))
    # main building (lapak) centre-left
    if key:
        d, v = LAPAK[key], V4[key]
        bx0, bx1, by0, by1 = 300, 1320, 330, 700
        dr.rectangle([bx0, by0, bx1, by1], fill=d["light"])
        if d["kind"] == "mosque":
            dr.pieslice([560, 130, 1060, 470], 180, 360, fill=v["alt"])
            dr.line([810, 130, 810, 66], fill=d["accent"], width=9)
            dr.ellipse([786, 30, 834, 78], fill=d["accent"])
            for mx in (370, 1250):
                dr.rectangle([mx-36, 300, mx+36, by1], fill=d["light"])
                dr.polygon([(mx-56, 300), (mx+56, 300), (mx, 196)], fill=v["alt"])
            for i in range(4):
                x = 520 + i*180
                dr.rounded_rectangle([x, 500, x+110, by1], 55, fill=(255,230,170) if night else d["dark"])
        elif d["kind"] == "campus":
            dr.polygon([(bx0-50, by0), (bx1+50, by0), (810, 200)], fill=v["alt"])
            for i in range(6):
                x = 380 + i*150
                dr.rectangle([x, 430, x+96, 560], fill=(255,228,160) if night else (110,156,196),
                             outline=d["dark"], width=5)
            dr.rectangle([740, 560, 880, by1], fill=d["dark"])
        elif d["kind"] == "market":
            dr.polygon([(bx0-40, by0+70), (bx1+40, by0+70), (bx1-80, by0-30), (bx0+80, by0-30)], fill=d["dark"])
            for i in range(3):
                x = 350 + i*330
                for s_ in range(5):
                    c = v["alt"] if s_ % 2 == 0 else (252,248,238)
                    dr.polygon([(x+s_*60, 470), (x+(s_+1)*60, 470),
                                (x+(s_+1)*60+24, 556), (x+s_*60+24, 556)], fill=c)
                for cx_ in range(4):
                    cc = [(216,84,48),(240,170,40),(84,160,72),(200,60,90)][(cx_+i) % 4]
                    dr.ellipse([x+24+cx_*72, 590, x+88+cx_*72, 654], fill=cc)
        else:
            for i in range(3):
                x = 370 + i*320
                dr.rectangle([x, 470, x+272, 660], fill=(255,238,196) if night else (168,208,226),
                             outline=d["dark"], width=7)
                for sh in range(2):
                    y = 520 + sh*72
                    dr.line([x+14, y+40, x+258, y+40], fill=(250,250,248), width=7)
                    for b in range(5):
                        bc = [(216,84,48),(52,130,200),(240,180,40),(84,170,90)][(b+sh+i) % 4]
                        dr.rounded_rectangle([x+24+b*48, y, x+56+b*48, y+40], 6, fill=bc)
            dr.rectangle([1180, 470, 1296, by1], fill=d["dark"])
        dr.rectangle([bx0, by0, bx1, by0+92], fill=d["main"])
        text_c(dr, (bx0+bx1)//2, by0+16, d["name"], fit_font(dr, d["name"], 940, 64), (255,255,255))
        # bunting / string lights
        for i in range(20):
            x = bx0 + i*52; y = by0+108 + int(20*math.sin(i/19*math.pi))
            dr.ellipse([x+16, y, x+36, y+24],
                       fill=[(255,210,90),(255,120,120),(140,220,255),(170,255,170)][i % 4])
    else:
        # generic street shops row
        for i, c in enumerate([(220,120,90),(120,170,220),(240,200,110),(150,200,150)]):
            x = 240 + i*360
            dr.rectangle([x, 380, x+320, 700], fill=c)
            dr.polygon([(x-16, 380), (x+336, 380), (x+160, 300)], fill=(120,70,50))
            dr.rectangle([x+36, 500, x+150, 640], fill=(255,238,196) if night else (168,208,226))
            dr.rectangle([x+190, 500, x+284, 700], fill=(70,56,48))
            text_c(dr, x+160, 404, ["TOKO BERKAH","BENGKEL JAYA","SALON AYU","FOTOKOPI"][i],
                   fit_font(dr, "BENGKEL JAYA", 300, 44), (255,255,255))
    # road with perspective + parking bays
    dr.polygon([(0, H), (W, H), (W, 700), (0, 700)], fill=(74,76,84) if night else (104,106,112))
    dr.polygon([(0, H), (W, H), (1500, 700), (420, 700)], fill=(62,64,72) if night else (92,94,100))
    for i in range(9):  # centre dashes converging
        t = i/8; y = 730 + t*330; wdt = 8 + t*46; cx = 960 - t*60
        dr.polygon([(cx-wdt/2, y), (cx+wdt/2, y), (cx+wdt/2+6, y+16+t*40), (cx-wdt/2-6, y+16+t*40)],
                   fill=(250,230,150))
    for i in range(6):  # bay lines left
        x = 60 + i*250
        dr.line([x, H, x+150, 716], fill=(245,245,240), width=10)
    # puddle reflections when raining
    if rain:
        for _ in range(14):
            x, y = rng.integers(80, W-300), rng.integers(760, H-60)
            ww, hh = rng.integers(120, 340), rng.integers(16, 40)
            dr.ellipse([x, y, x+ww, y+hh], fill=(170,205,232,150))
            dr.ellipse([x+ww//3, y+4, x+ww//3+40, y+hh-4], fill=(255,230,170,170))
    # trees + lamps
    tree(dr, 120, 730, 330, (36,92,52) if night else (56,132,64))
    tree(dr, 1820, 730, 310, (36,92,52) if night else (64,142,70))
    lamp_post(dr, 250, 760, 300, lit=night or rain)
    lamp_post(dr, 1560, 760, 300, lit=night or rain)
    # parked row + a car
    cols = [(200,60,55),(40,110,190),(240,170,40),(60,160,90),(150,80,190),(240,240,240)]
    for i in range(4):
        motorbike(dr, 330 + i*300, 880, 330, cols[(i+seed) % 6],
                  rider=(90,140,220) if i == 1 else None)
    car(dr, 1560, 910, 560, (36,44,64) if name == "gallery7" else (190,60,55),
        taxi=(name == "gallery6"))
    if name == "gallery7":  # red carpet + cones
        dr.polygon([(1180, H), (1700, H), (1600, 900), (1400, 900)], fill=(196,40,52))
        for x in (1220, 1660):
            dr.polygon([(x-34, 1010), (x+34, 1010), (x, 920)], fill=(245,130,30))
            dr.rectangle([x-24, 962, x+24, 982], fill=(255,255,255))
    # hero kang parkir, big, right-of-centre foreground
    hx, hy, hs = 1080, 1052, 430
    person(dr, hx, hy, hs, (245,130,30), pants=(44,50,66), arm_up=True)
    dr.rectangle([hx-72, hy-366, hx+72, hy-338], fill=(250,230,80))     # reflective band
    dr.rectangle([hx-72, hy-262, hx+72, hy-238], fill=(250,230,80))
    dr.pieslice([hx-56, hy-492, hx+56, hy-392], 180, 360, fill=(240,180,40))  # cap
    dr.ellipse([hx-74, hy-442, hx+74, hy-414], fill=(214,150,30))
    if rain:  # yellow raincoat hood hint
        dr.arc([hx-66, hy-500, hx+66, hy-380], 180, 360, fill=(250,214,60), width=22)
    # whistle + lanyard
    dr.line([hx, hy-372, hx+30, hy-300], fill=(40,40,46), width=5)
    dr.ellipse([hx+22, hy-312, hx+52, hy-288], fill=(220,60,55))
    # supporting NPCs
    person(dr, 760, 990, 300, (70,130,200), hijab=(250,240,230))
    person(dr, 1420, 980, 290, (60,170,110))
    if rain:
        for x, c in [(760, (220,60,90)), (1420, (60,140,220))]:
            dr.pieslice([x-150, 640, x+150, 800], 180, 360, fill=c)
            dr.line([x, 712, x, 860], fill=(60,56,50), width=7)
        for _ in range(420):
            x, y = rng.integers(0, W), rng.integers(0, H)
            dr.line([x, y, x-9, y+34], fill=(200,224,248,170), width=3)
    # title plate (illustration caption, bottom-left)
    plate_w = 980 if name == "loading" else 820
    dr.rounded_rectangle([56, H-196, 56+plate_w, H-48], 30, fill=(18,24,38,216))
    dr.rectangle([56, H-196, 76, H-48], fill=(245,150,40))
    dr.text((112, H-178), title, font=fit_font(dr, title, plate_w-90, 72), fill=(255,255,255))
    dr.text((114, H-96), sub, font=fit_font(dr, sub, plate_w-90, 40, bold=False), fill=(255,214,150))
    img = img.convert("RGB")
    # vignette
    yy, xx = np.mgrid[0:H, 0:W]
    dist = np.sqrt(((xx-W/2)/(W/2))**2 + ((yy-H/2)/(H/2))**2)
    a = np.asarray(img).astype(np.float32) * (1 - 0.20*np.clip(dist-0.55, 0, 1))[..., None]
    return texture_overlay(to_img(a), seed, 6, 0.04)

def gen_art():
    out = os.path.join(ASSETS, "art"); total = 0
    for i, (name, cfg) in enumerate(SCENES.items()):
        total += save(art_scene(name, cfg, 4100 + i*37), os.path.join(out, name + ".jpg"), 86)
        print(f"  art {name} done", flush=True)
    return total

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["textures", "lapak", "decals", "art"])
    args = ap.parse_args()
    jobs = [("textures", gen_textures), ("lapak", gen_lapak),
            ("decals", gen_decals), ("art", gen_art)]
    grand = 0
    for name, fn in jobs:
        if args.only and args.only != name:
            continue
        print(f"[{name}]", flush=True)
        sub = fn(); grand += sub
        print(f"[{name}] {sub/1024/1024:.2f} MiB", flush=True)
    print(f"TOTAL generated this run: {grand/1024/1024:.2f} MiB")

if __name__ == "__main__":
    main()
