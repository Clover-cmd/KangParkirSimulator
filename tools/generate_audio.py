#!/usr/bin/env python3
"""
Kang Parkir Simulator v3 — original synthesized audio assets.
Everything is generated from scratch with numpy (no samples, no copyrighted
material) and encoded to OGG Vorbis with ffmpeg/libvorbis.

Usage:  python3 generate_audio.py [name ...]   # default: all assets
Output: ../public/assets/audio/*.ogg
"""
import os, sys, math, subprocess, tempfile, wave
import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "assets", "audio")
rng_global = np.random.default_rng(20261229)

# ---------------------------------------------------------------- helpers
def midi(m): return 440.0 * 2.0 ** ((m - 69) / 12.0)

def pan_gains(pan):
    """constant-power pan, pan in [-1, 1]"""
    a = (pan + 1.0) * math.pi / 4.0
    return math.cos(a), math.sin(a)

def add(buf, sig, start, pan=0.0, gain=1.0):
    """Add mono signal into stereo buffer at sample `start` (wraps = loop-safe)."""
    n = len(buf); L = len(sig)
    if L == 0: return
    gl, gr = pan_gains(pan)
    idx = (start + np.arange(L)) % n
    np.add.at(buf[:, 0], idx, sig * (gain * gl))
    np.add.at(buf[:, 1], idx, sig * (gain * gr))

def add_stereo(buf, sig, start=0, gain=1.0):
    n = len(buf); L = len(sig)
    idx = (start + np.arange(L)) % n
    np.add.at(buf[:, 0], idx, sig[:, 0] * gain)
    np.add.at(buf[:, 1], idx, sig[:, 1] * gain)

def env_adsr(n, a=0.01, d=0.08, s=0.7, r=0.08):
    t = np.arange(n) / SR
    e = np.ones(n)
    na, nd, nr = int(a*SR), int(d*SR), int(r*SR)
    if na: e[:na] = np.linspace(0, 1, na) ** 1.5
    if nd and na+nd < n: e[na:na+nd] = np.linspace(1, s, nd)
    if na+nd < n: e[na+nd:] = s
    if nr and nr < n: e[-nr:] *= np.linspace(1, 0, nr) ** 1.2
    return e

def env_decay(n, tau=0.15, attack=0.003):
    t = np.arange(n) / SR
    e = np.exp(-t / tau)
    na = max(1, int(attack*SR)); e[:na] *= np.linspace(0, 1, na)
    return e

def filtered_noise(n, lo, hi, rng, slope=0.0):
    """Circular (loop-seamless) band-limited noise via FFT."""
    x = rng.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0/SR)
    mask = np.zeros_like(f)
    inside = (f >= lo) & (f <= hi)
    mask[inside] = 1.0
    # soft edges (one octave)
    below = (f >= lo/2) & (f < lo); above = (f > hi) & (f <= hi*2)
    if lo > 0: mask[below] = (f[below]/(lo)) ** 2
    mask[above] = (hi/np.maximum(f[above], 1)) ** 2
    if slope: mask *= np.where(f > 0, (np.maximum(f, 20)/1000.0) ** slope, 0)
    y = np.fft.irfft(X * mask, n)
    return y / (np.std(y) + 1e-9)

def smooth(x, k):
    if k <= 1: return x
    ker = np.ones(k)/k
    return np.convolve(np.concatenate([x[-k:], x, x[:k]]), ker, mode='same')[k:-k]

def master(buf, rms_db=-15.0, peak_db=-1.0):
    """Soft-clip, then normalize to RMS target capped by peak ceiling."""
    buf = np.tanh(buf * 1.15) / math.tanh(1.15)
    rms = np.sqrt(np.mean(buf**2)) + 1e-12
    g = 10 ** (rms_db/20.0) / rms
    peak = np.max(np.abs(buf)) * g
    ceil = 10 ** (peak_db/20.0)
    if peak > ceil: g *= ceil / peak
    return (buf * g).astype(np.float32)

def master_peak(buf, peak_db=-2.0):
    buf = np.tanh(buf * 1.1) / math.tanh(1.1)
    peak = np.max(np.abs(buf)) + 1e-12
    return (buf * (10 ** (peak_db/20.0) / peak)).astype(np.float32)

def encode(buf, name, bitrate_k):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    pcm = np.clip(buf, -1, 1)
    ints = (pcm * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tf:
        tmp = tf.name
    try:
        with wave.open(tmp, 'wb') as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes(ints.tobytes())
        # managed-bitrate Vorbis so actual size tracks the target
        # (plain -b:a is VBR and undershoots badly on tonal synth material)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', tmp,
                        '-c:a', 'libvorbis', '-b:a', f'{bitrate_k}k',
                        '-minrate', f'{int(bitrate_k*0.9)}k',
                        '-maxrate', f'{int(bitrate_k*1.1)}k',
                        '-ar', str(SR), '-ac', '2', path], check=True)
    finally:
        os.unlink(tmp)
    dur = len(buf)/SR; size = os.path.getsize(path)
    print(f"{name:24s} {dur:7.2f}s  {size/1024:9.1f} KiB  {bitrate_k}k", flush=True)
    return size

# ---------------------------------------------------------------- instruments
_cache = {}
def tone(freq, dur, kind='suling', vel=1.0):
    key = (round(freq, 1), round(dur, 3), kind)
    if key in _cache: return _cache[key] * vel
    n = max(64, int(dur*SR)); t = np.arange(n)/SR
    if kind == 'suling':        # breathy bamboo-flute-ish lead
        vib = 1 + 0.006*np.sin(2*np.pi*5.2*t) * np.minimum(1, t*4)
        ph = 2*np.pi*freq*np.cumsum(vib)/SR
        y = np.sin(ph) + 0.28*np.sin(2*ph) + 0.07*np.sin(3*ph)
        y *= env_adsr(n, 0.03, 0.1, 0.85, 0.09)
    elif kind == 'accordion':   # dangdut organ/accordion lead
        vib = 1 + 0.004*np.sin(2*np.pi*6.0*t)
        ph = 2*np.pi*freq*np.cumsum(vib)/SR
        y = (np.sin(ph) + 0.55*np.sin(2*ph) + 0.34*np.sin(3*ph)
             + 0.18*np.sin(4*ph) + 0.10*np.sin(5*ph) + 0.35*np.sin(ph*1.003))
        y *= env_adsr(n, 0.015, 0.06, 0.8, 0.06)
    elif kind == 'brass':
        y = np.zeros(n)
        for h in range(1, 9): y += np.sin(2*np.pi*freq*h*t) / h**1.15
        y *= env_adsr(n, 0.02, 0.08, 0.75, 0.07)
    elif kind == 'gambus':      # plucked lute arpeggio
        y = np.zeros(n)
        for h in range(1, 7): y += np.sin(2*np.pi*freq*h*t + 0.1*h) / h**1.5
        y *= env_decay(n, tau=min(0.32, dur*0.8), attack=0.002)
    elif kind == 'keys':        # soft electric-piano chord
        y = (np.sin(2*np.pi*freq*t) + 0.35*np.sin(2*np.pi*freq*2*t)
             + 0.12*np.sin(2*np.pi*freq*3.01*t))
        y *= env_decay(n, tau=max(0.25, dur*0.9), attack=0.005)
    elif kind == 'bass':
        y = (np.sin(2*np.pi*freq*t) + 0.45*np.sin(2*np.pi*freq*2*t)
             + 0.16*np.sin(2*np.pi*freq*3*t))
        y *= env_adsr(n, 0.008, 0.07, 0.75, 0.05)
    elif kind == 'stringpad':
        y = np.zeros(n)
        for det in (-0.004, 0.0, 0.004):
            for h in range(1, 6):
                y += np.sin(2*np.pi*freq*(1+det)*h*t) / h**1.7
        y *= env_adsr(n, min(0.4, dur*0.3), 0.2, 0.8, min(0.4, dur*0.3))
    else:
        y = np.sin(2*np.pi*freq*t) * env_adsr(n)
    y = (y / (np.max(np.abs(y)) + 1e-9)).astype(np.float64)
    _cache[key] = y
    return y * vel

_drum_cache = {}
def drum(kind, rng):
    if kind in _drum_cache: return _drum_cache[kind]
    if kind == 'kick':
        n = int(0.28*SR); t = np.arange(n)/SR
        f = 130*np.exp(-t*28) + 42
        y = np.sin(2*np.pi*np.cumsum(f)/SR) * env_decay(n, 0.09, 0.001)
    elif kind == 'snare':
        n = int(0.22*SR); t = np.arange(n)/SR
        noise = smooth(rng.standard_normal(n), 3)
        y = (0.8*noise + 0.5*np.sin(2*np.pi*190*t)) * env_decay(n, 0.055, 0.001)
    elif kind == 'hat':
        n = int(0.07*SR)
        noise = rng.standard_normal(n); noise = np.diff(np.concatenate([[0], noise]))
        y = noise * env_decay(n, 0.016, 0.0005)
    elif kind == 'hatopen':
        n = int(0.35*SR)
        noise = rng.standard_normal(n); noise = np.diff(np.concatenate([[0], noise]))
        y = noise * env_decay(n, 0.11, 0.0005)
    elif kind == 'shaker':
        n = int(0.09*SR)
        noise = rng.standard_normal(n); noise = np.diff(np.concatenate([[0], noise]))
        y = noise * env_adsr(n, 0.012, 0.02, 0.5, 0.04)
    elif kind == 'kendang_dum':   # low kendang membrane
        n = int(0.4*SR); t = np.arange(n)/SR
        f = 210*np.exp(-t*16) + 78
        y = (np.sin(2*np.pi*np.cumsum(f)/SR)
             + 0.4*np.sin(2*np.pi*np.cumsum(f*1.5)/SR)) * env_decay(n, 0.13, 0.001)
    elif kind == 'kendang_tak':   # high kendang slap
        n = int(0.16*SR); t = np.arange(n)/SR
        f = 900*np.exp(-t*40) + 420
        noise = smooth(rng.standard_normal(n), 2)
        y = (0.7*np.sin(2*np.pi*np.cumsum(f)/SR) + 0.45*noise) * env_decay(n, 0.035, 0.0005)
    elif kind == 'ketipung':
        n = int(0.2*SR); t = np.arange(n)/SR
        f = 520*np.exp(-t*22) + 240
        y = np.sin(2*np.pi*np.cumsum(f)/SR) * env_decay(n, 0.06, 0.001)
    else:
        y = np.zeros(64)
    y = y / (np.max(np.abs(y)) + 1e-9)
    _drum_cache[kind] = y
    return y

# ---------------------------------------------------------------- music
# Melodic motifs: (step16, scale_degree, length_steps). Degrees index the
# track scale (can exceed one octave). Hand-written, original.
MOTIFS = {
 'menu_a': [(0,4,3),(4,5,2),(6,4,2),(8,2,3),(12,1,4)],
 'menu_b': [(0,2,2),(2,4,2),(4,5,3),(8,7,3),(12,5,2),(14,4,2)],
 'menu_c': [(0,7,4),(4,5,2),(6,4,2),(8,5,3),(12,4,4)],
 'menu_d': [(0,4,2),(2,2,2),(4,1,3),(8,2,2),(10,1,2),(12,0,4)],
 'shift_a':[(0,7,2),(2,6,1),(3,7,2),(6,9,2),(8,7,2),(10,6,1),(11,5,2),(14,4,2)],
 'shift_b':[(0,4,2),(3,5,2),(6,7,3),(10,6,2),(12,5,2),(14,4,2)],
 'shift_c':[(0,9,3),(4,7,2),(6,6,2),(8,7,2),(11,9,2),(14,11,2)],
 'shift_d':[(0,7,2),(2,5,2),(4,4,2),(6,3,2),(8,2,3),(12,1,2),(14,0,2)],
 'event_a':[(0,7,2),(2,7,1),(3,9,2),(6,11,2),(8,9,2),(10,7,2),(12,9,2),(14,7,2)],
 'event_b':[(0,11,3),(4,9,2),(6,7,2),(8,9,2),(10,11,2),(12,12,4)],
 'event_c':[(0,7,1),(1,9,1),(2,11,2),(4,9,2),(6,7,2),(8,5,2),(10,7,2),(12,4,4)],
 'event_d':[(0,9,2),(2,7,2),(4,5,2),(6,4,2),(8,2,2),(10,4,2),(12,7,4)],
}

def make_music(cfg):
    bpm, bars = cfg['bpm'], cfg['bars']
    beat = 60.0/bpm; step = beat/4.0; bar_dur = beat*4
    total = bar_dur * bars
    n = int(round(total*SR))
    buf = np.zeros((n, 2))
    lead_buf = np.zeros((n, 2))
    rng = np.random.default_rng(cfg['seed'])
    scale = cfg['scale']; base = cfg['base']          # base midi for degree 0
    prog = cfg['prog']                                 # [(root_midi, [chord midis]), ...] per bar cycle
    motifs = cfg['motifs']
    def deg_midi(d):
        octv, idx = divmod(d, len(scale))
        return base + 12*octv + scale[idx]
    for bar in range(bars):
        root, chord = prog[bar % len(prog)]
        section = (bar // 8) % 4        # 0 intro-ish 1 verse 2 chorus 3 break
        bar_start = int(bar * bar_dur * SR)
        def at(s): return bar_start + int(s*step*SR)
        # --- pad / keys chord (whole bar) ---
        if section != 3 or bar % 2 == 0:
            for i, cm in enumerate(chord):
                add(buf, tone(midi(cm), bar_dur*0.98, 'stringpad'),
                    bar_start, pan=-0.35+0.35*i, gain=cfg['pad'])
        # --- chord stabs (dangdut offbeat) ---
        if section in (1, 2):
            for s in (2, 6, 10, 14):
                for i, cm in enumerate(chord):
                    add(buf, tone(midi(cm+12), step*1.8, 'keys'),
                        at(s), pan=-0.3+0.3*i, gain=cfg['stab'])
        # --- gambus arpeggio 16ths ---
        if section != 0:
            arp = chord + [chord[1]+12, chord[2]+12]
            for s in range(16):
                cm = arp[(s + (bar % 3)) % len(arp)] + 12
                add(buf, tone(midi(cm), step*2.2, 'gambus'),
                    at(s), pan=0.45 if s % 2 else -0.45, gain=cfg['arp'])
        # --- bass: dangdut syncopation ---
        bass_pat = [(0,0),(3,0),(6,12),(8,0),(11,7),(14,12)] if cfg['koplo'] \
            else [(0,0),(6,7),(8,0),(14,12)]
        if section == 3: bass_pat = [(0,0),(8,7)]
        for s, iv in bass_pat:
            add(buf, tone(midi(root-12+iv), step*2.6, 'bass'), at(s), pan=0, gain=cfg['bass'])
        # --- drums ---
        inten = [0.55, 0.85, 1.0, 0.45][section]
        kick_steps = [0, 6, 8, 14] if cfg['koplo'] else [0, 8]
        if section == 2 and cfg['koplo']: kick_steps = [0, 3, 6, 8, 11, 14]
        for s in kick_steps:
            add(buf, drum('kick', rng), at(s), 0, cfg['kick']*inten)
        if section != 0:
            for s in (4, 12):
                add(buf, drum('snare', rng), at(s), -0.08, cfg['snare']*inten)
        for s in range(0, 16, 2):
            add(buf, drum('hat', rng), at(s), 0.3, cfg['hat']*inten*(0.7 if s % 4 else 1.0))
        if section == 2:
            add(buf, drum('hatopen', rng), at(14), 0.3, cfg['hat']*0.9)
            for s in range(16):
                add(buf, drum('shaker', rng), at(s), -0.4, 0.05*inten)
        # kendang interlock
        dum_steps = [0, 7, 8, 15] if cfg['koplo'] else [0, 10]
        tak_steps = [3, 6, 11, 14] if cfg['koplo'] else [6, 14]
        for s in dum_steps:
            add(buf, drum('kendang_dum', rng), at(s), -0.25, cfg['kendang']*inten)
        for s in tak_steps:
            add(buf, drum('kendang_tak', rng), at(s), 0.25, cfg['kendang']*0.8*inten)
        if section == 2:
            for s in (2, 5, 9, 13):
                add(buf, drum('ketipung', rng), at(s), 0.1, cfg['kendang']*0.55)
        # fill at end of every 8 bars
        if bar % 8 == 7:
            for i, s in enumerate((12, 13, 14, 15)):
                add(buf, drum('kendang_tak' if i % 2 else 'ketipung', rng),
                    at(s), -0.3+0.2*i, cfg['kendang']*(0.7+0.12*i))
                add(buf, drum('snare', rng), at(s), 0, cfg['snare']*0.5)
        # --- lead melody ---
        if section != 0:
            motif = MOTIFS[motifs[(bar // 2) % len(motifs)]]
            octave = 12 if section == 2 else 0
            for s, d, ln in motif:
                m = deg_midi(d) + octave
                add(lead_buf, tone(midi(m), step*ln*0.96, cfg['lead']),
                    at(s), pan=0.05, gain=cfg['lead_gain'])
            # harmony third below in chorus
            if section == 2 and cfg.get('harmony'):
                for s, d, ln in motif:
                    m = deg_midi(d-2) + octave
                    add(lead_buf, tone(midi(m), step*ln*0.96, cfg['lead']),
                        at(s), pan=-0.35, gain=cfg['lead_gain']*0.45)
        # brass stabs on event chorus
        if cfg.get('brass') and section == 2 and bar % 2 == 0:
            for s in (0, 7, 10):
                for cm in chord:
                    add(buf, tone(midi(cm+12), step*1.6, 'brass'), at(s), pan=0.15, gain=0.10)
    # circular dotted-echo on lead (loop-safe)
    delay = int(step*3*SR)
    echo = np.roll(lead_buf[:, ::-1], delay, axis=0) * 0.16
    buf += lead_buf + echo
    return master(buf, rms_db=cfg['rms'])

MUSIC = {
 'music-menu.ogg': dict(bpm=96, bars=56, seed=11, base=69,  # A major pentatonic-ish
    scale=[0,2,4,7,9], lead='suling', koplo=False, harmony=False, brass=False,
    prog=[(57,[57,60,64]), (53,[53,57,60]), (48,[48,52,55]), (55,[55,59,62])],
    motifs=['menu_a','menu_b','menu_c','menu_d'],
    pad=0.10, stab=0.07, arp=0.10, bass=0.34, kick=0.5, snare=0.28, hat=0.10,
    kendang=0.22, lead_gain=0.34, rms=-15.0),
 'music-shift.ogg': dict(bpm=116, bars=64, seed=22, base=62,  # D minor dangdut
    scale=[0,2,3,5,7,8,10], lead='accordion', koplo=True, harmony=True, brass=False,
    prog=[(50,[50,53,57]), (46,[46,50,53]), (53,[53,57,60]), (45,[45,49,52])],
    motifs=['shift_a','shift_b','shift_c','shift_d'],
    pad=0.08, stab=0.10, arp=0.11, bass=0.40, kick=0.62, snare=0.36, hat=0.12,
    kendang=0.34, lead_gain=0.30, rms=-14.0),
 'music-event.ogg': dict(bpm=132, bars=72, seed=33, base=64,  # E minor koplo party
    scale=[0,2,3,5,7,9,10], lead='accordion', koplo=True, harmony=True, brass=True,
    prog=[(52,[52,55,59]), (48,[48,52,55]), (55,[55,59,62]), (50,[50,54,57])],
    motifs=['event_a','event_b','event_c','event_d'],
    pad=0.07, stab=0.11, arp=0.12, bass=0.42, kick=0.66, snare=0.40, hat=0.13,
    kendang=0.38, lead_gain=0.30, rms=-13.5),
}

# ---------------------------------------------------------------- ambience
def chirp(dur, f0, f1, rng, harmonics=0.25):
    n = int(dur*SR); t = np.arange(n)/SR
    f = f0 + (f1-f0)*(t/dur) + 180*np.sin(2*np.pi*22*t)
    ph = 2*np.pi*np.cumsum(f)/SR
    y = np.sin(ph) + harmonics*np.sin(2*ph)
    return y * env_adsr(n, 0.015, 0.03, 0.8, 0.04)

def passing_vehicle(buf, start_s, dur, rng, kind='motor'):
    n = int(dur*SR); t = np.arange(n)/SR
    bell = np.sin(np.pi*t/dur) ** 1.6
    if kind == 'motor':
        f = 150 - 55*(t/dur) + 12*np.sin(2*np.pi*9*t)   # doppler-ish drop
        ph = 2*np.pi*np.cumsum(f)/SR
        y = (np.sin(ph) + 0.6*np.sin(2*ph) + 0.3*np.sin(3*ph)) * 0.5
        noise = smooth(rng.standard_normal(n), 24) * 1.6
    else:
        f = 85 - 28*(t/dur)
        ph = 2*np.pi*np.cumsum(f)/SR
        y = (np.sin(ph) + 0.5*np.sin(2*ph)) * 0.6
        noise = smooth(rng.standard_normal(n), 48) * 2.2
    sig = (y + noise) * bell
    pan = np.linspace(-0.85, 0.85, n) * (1 if rng.random() > 0.5 else -1)
    gl = np.cos((pan+1)*math.pi/4); gr = np.sin((pan+1)*math.pi/4)
    idx = (int(start_s*SR) + np.arange(n)) % len(buf)
    np.add.at(buf[:, 0], idx, sig*gl); np.add.at(buf[:, 1], idx, sig*gr)

def make_ambience(kind, dur=110.0):
    n = int(dur*SR); buf = np.zeros((n, 2))
    rng = np.random.default_rng({'day': 101, 'night': 202, 'rain': 303}[kind])
    t = np.arange(n)/SR
    if kind == 'day':
        # distant traffic bed + city rumble
        for ch in range(2):
            buf[:, ch] += 0.16*filtered_noise(n, 40, 500, rng, slope=-0.4)
            buf[:, ch] += 0.05*filtered_noise(n, 500, 3000, rng, slope=-0.7)
        buf *= (0.85 + 0.15*np.sin(2*np.pi*3*t/dur))[:, None]
        for i in range(26):   # passing motorbikes / cars
            passing_vehicle(buf, rng.uniform(0, dur-6), rng.uniform(3, 5.5), rng,
                            'motor' if rng.random() < 0.75 else 'car')
        for i in range(46):   # birds
            st = rng.uniform(0, dur-2); pan = rng.uniform(-0.8, 0.8)
            base_f = rng.uniform(2400, 4200)
            for j in range(rng.integers(2, 5)):
                add(buf, chirp(rng.uniform(0.09, 0.2), base_f*rng.uniform(0.9, 1.15),
                               base_f*rng.uniform(0.75, 1.3), rng),
                    int((st + j*rng.uniform(0.16, 0.3))*SR), pan, rng.uniform(0.03, 0.09))
        for i in range(7):    # distant faint horns
            st = int(rng.uniform(2, dur-3)*SR); f = rng.choice([370, 415, 466])
            nn = int(0.35*SR); tt = np.arange(nn)/SR
            y = (np.sin(2*np.pi*f*tt)+0.4*np.sin(2*np.pi*f*2*tt))*env_adsr(nn,0.02,0.05,0.8,0.08)
            add(buf, y, st, rng.uniform(-0.7, 0.7), 0.035)
        # soft wind in trees
        for ch in range(2):
            buf[:, ch] += 0.05*filtered_noise(n, 300, 1600, rng, slope=-0.5) \
                          * (0.6+0.4*np.sin(2*np.pi*5*t/dur+ch))
        return master(buf, rms_db=-21.0, peak_db=-3.0)
    if kind == 'night':
        for ch in range(2):
            buf[:, ch] += 0.10*filtered_noise(n, 35, 380, rng, slope=-0.4)
            buf[:, ch] += 0.025*filtered_noise(n, 400, 2000, rng, slope=-0.7)
        for i in range(9):    # sparse late traffic
            passing_vehicle(buf, rng.uniform(0, dur-7), rng.uniform(4, 6.5), rng,
                            'motor' if rng.random() < 0.6 else 'car')
        # crickets: several pulsed high tones, periodic AM = loop-safe
        for i in range(14):
            f = rng.uniform(3900, 5200); pan = rng.uniform(-0.9, 0.9)
            rate = rng.choice([13, 17, 19, 23, 29])  # integer Hz -> periodic over 1s grid
            pulse = (np.sin(2*np.pi*rate*t + rng.uniform(0, 6)) > 0.25).astype(float)
            pulse = smooth(pulse, 220)
            slow = 0.55 + 0.45*np.sin(2*np.pi*rng.choice([2,3,4])*t/dur + rng.uniform(0, 6))
            y = np.sin(2*np.pi*f*t + rng.uniform(0, 6)) * pulse * slow
            gl, gr = pan_gains(pan)
            buf[:, 0] += y*gl*0.028; buf[:, 1] += y*gr*0.028
        for i in range(10):   # night bird / owl-ish hoots
            st = int(rng.uniform(0, dur-2)*SR)
            nn = int(0.45*SR); tt = np.arange(nn)/SR
            f = 380 + 60*np.sin(np.pi*tt/0.45)
            y = np.sin(2*np.pi*np.cumsum(f)/SR)*env_adsr(nn,0.06,0.1,0.8,0.15)
            add(buf, y, st, rng.uniform(-0.7, 0.7), 0.05)
        for i in range(26):   # faint insect ticks / distant frogs
            st = int(rng.uniform(0, dur-1)*SR)
            add(buf, chirp(0.07, rng.uniform(900, 1400), rng.uniform(700, 1000), rng, 0.1),
                st, rng.uniform(-0.8, 0.8), 0.025)
        return master(buf, rms_db=-23.0, peak_db=-3.0)
    # rain
    for ch in range(2):
        buf[:, ch] += 0.30*filtered_noise(n, 250, 9000, rng, slope=-0.55)
        buf[:, ch] += 0.14*filtered_noise(n, 60, 600, rng, slope=-0.3)
    buf *= (0.88 + 0.12*np.sin(2*np.pi*4*t/dur))[:, None]   # gusts, periodic
    for i in range(2400):     # individual droplet patter
        st = int(rng.uniform(0, dur-0.1)*SR)
        nn = int(rng.uniform(0.015, 0.05)*SR); tt = np.arange(nn)/SR
        f = rng.uniform(1200, 4200)
        y = np.sin(2*np.pi*f*tt)*env_decay(nn, 0.008, 0.0005)
        add(buf, y, st, rng.uniform(-1, 1), rng.uniform(0.015, 0.06))
    for i in range(16):       # drips from awning / zinc roof, metallic
        st = int(rng.uniform(0, dur-1)*SR)
        nn = int(0.35*SR); tt = np.arange(nn)/SR
        f = rng.uniform(700, 1500)
        y = (np.sin(2*np.pi*f*tt)+0.5*np.sin(2*np.pi*f*2.76*tt)
             +0.25*np.sin(2*np.pi*f*5.4*tt))*env_decay(nn, 0.07, 0.001)
        add(buf, y, st, rng.uniform(-0.8, 0.8), 0.07)
    for i in range(7):        # wet-road passes, splashing
        passing_vehicle(buf, rng.uniform(0, dur-7), rng.uniform(4, 6), rng,
                        'motor' if rng.random() < 0.5 else 'car')
    for i in range(4):        # far thunder rumbles
        st = int(rng.uniform(0, dur-6)*SR); nn = int(rng.uniform(2.5, 4.5)*SR)
        y = filtered_noise(nn, 30, 220, rng, slope=-0.5)
        y *= env_adsr(nn, 0.5, 0.8, 0.55, 1.4)
        add(buf, y, st, rng.uniform(-0.4, 0.4), 0.22)
    return master(buf, rms_db=-20.0, peak_db=-3.0)

# ---------------------------------------------------------------- engines
def rpm_curve(dur, idle, peak, style, total=None):
    """Periodic RPM profile: idle -> revs -> idle (loops).
    `total` may exceed `dur` to render a crossfade tail past the loop point."""
    total = total or dur
    t = (np.arange(int(total*SR))/SR % dur) / dur
    if style == 'cvt':        # smooth scooter sweep
        pts = [(0,idle),(0.16,idle),(0.34,peak*0.72),(0.5,peak*0.55),
               (0.66,peak),(0.8,peak*0.6),(0.92,idle*1.15),(1,idle)]
    elif style == 'gears':    # stepped gear changes
        pts = [(0,idle),(0.14,idle),(0.3,peak),(0.36,peak*0.62),(0.52,peak),
               (0.58,peak*0.66),(0.74,peak*0.92),(0.86,idle*1.3),(1,idle)]
    elif style == 'blips':    # sport throttle blips
        pts = [(0,idle),(0.12,idle),(0.2,peak),(0.28,idle*1.4),(0.38,peak),
               (0.46,idle*1.3),(0.6,peak*0.85),(0.78,peak*0.7),(0.9,idle*1.2),(1,idle)]
    elif style == 'rattly':   # old ojek, uneven
        pts = [(0,idle),(0.2,idle*1.1),(0.38,peak*0.7),(0.52,peak*0.55),
               (0.7,peak*0.85),(0.85,idle*1.25),(1,idle)]
    else:                     # car smooth pull
        pts = [(0,idle),(0.18,idle),(0.45,peak*0.8),(0.65,peak),(0.84,idle*1.5),(1,idle)]
    xs = np.array([p[0] for p in pts]); ys = np.array([p[1] for p in pts], float)
    rpm = np.interp(t, xs, ys)
    rpm = smooth(rpm, int(0.09*SR))
    return rpm

def make_engine(cfg, dur=16.0):
    xf = int(0.6*SR)
    n = int(dur*SR) + xf          # extra tail, folded into the head below
    t = np.arange(n)/SR
    rng = np.random.default_rng(cfg['seed'])
    rpm = rpm_curve(dur, cfg['idle'], cfg['peak'], cfg['style'], total=dur+0.6)
    if cfg.get('wobble'):   # uneven idle of an old engine
        rpm *= 1 + cfg['wobble']*np.sin(2*np.pi*7*t) * np.clip(1.6-rpm/cfg['idle'], 0, 1)
    crank = rpm/60.0
    fire = crank * cfg['cyl']/2.0          # 4-stroke firing frequency
    ph_fire = 2*np.pi*np.cumsum(fire)/SR
    ph_crank = 2*np.pi*np.cumsum(crank)/SR
    # exhaust pulse train: sharp pulse each firing
    frac = (ph_fire/(2*np.pi)) % 1.0
    pulse = np.exp(-frac*cfg['pulse_decay']) - 0.35*np.exp(-((frac-0.25)**2)/0.01)
    # harmonic body
    body = np.zeros(n)
    for h in range(1, cfg['harmonics']+1):
        body += np.sin(h*ph_fire + 0.3*h) / h**cfg['bright']
    body += 0.5*np.sin(ph_crank) + 0.25*np.sin(2*ph_crank)
    load = np.clip((rpm-cfg['idle'])/(cfg['peak']-cfg['idle']), 0, 1)
    # intake/exhaust noise, louder under load, amplitude-modulated by firing
    noise = filtered_noise(n, 300, cfg['noise_hi'], rng, slope=-0.4)
    noise *= (0.25 + 0.75*load) * (0.55 + 0.45*np.sin(ph_fire))
    y = cfg['pulse_mix']*pulse*(0.55+0.65*load) + 0.55*body + cfg['noise_mix']*noise
    if cfg.get('rattle'):   # loose bodywork rattle, bursts at certain rpm
        r = smooth(rng.standard_normal(n), 3)
        gate = (np.sin(2*np.pi*31*t) > 0.55) * np.clip(load*1.6, 0, 1)
        y += cfg['rattle'] * r * smooth(gate.astype(float), 400)
    if cfg.get('crackle'):  # exhaust pops on decel
        decel = np.clip(-np.gradient(smooth(rpm, 4000))*0.004, 0, 1)
        pops = (rng.random(n) < 0.00035*decel)
        idx = np.where(pops)[0]
        for i in idx:
            nn = int(0.05*SR); seg = rng.standard_normal(nn)*env_decay(nn, 0.012, 0.0005)
            e = min(n, i+nn); y[i:e] += seg[:e-i]*0.8
    # stereo: slight width via tiny circular delay on R
    buf = np.stack([y, np.roll(y, 37)*0.96 + 0.04*np.roll(noise, 211)], axis=1)
    # seamless loop: fold the 0.6 s tail (rendered past the loop point)
    # into the head with an equal-power crossfade, then trim to `dur`
    w = np.linspace(0, 1, xf)[:, None]
    head = buf[:xf]*np.sin(w*math.pi/2) + buf[-xf:]*np.cos(w*math.pi/2)
    buf = np.concatenate([head, buf[xf:-xf]], axis=0)
    return master(buf, rms_db=-13.5, peak_db=-2.0)

ENGINES = {
 'engine-matic.ogg':  dict(idle=1500, peak=6200, cyl=1, style='cvt',    seed=41,
    harmonics=10, bright=1.25, pulse_decay=7,  pulse_mix=0.55, noise_mix=0.16, noise_hi=4500),
 'engine-bebek.ogg':  dict(idle=1350, peak=7800, cyl=1, style='gears',  seed=42,
    harmonics=12, bright=1.05, pulse_decay=10, pulse_mix=0.75, noise_mix=0.20, noise_hi=6000),
 'engine-sport.ogg':  dict(idle=1650, peak=11200, cyl=2, style='blips', seed=43,
    harmonics=14, bright=0.85, pulse_decay=9,  pulse_mix=0.65, noise_mix=0.26, noise_hi=9000,
    crackle=True),
 'engine-ojek.ogg':   dict(idle=1250, peak=6400, cyl=1, style='rattly', seed=44,
    harmonics=11, bright=1.0,  pulse_decay=12, pulse_mix=0.85, noise_mix=0.22, noise_hi=5500,
    wobble=0.05, rattle=0.16, crackle=True),
 'engine-car.ogg':    dict(idle=820,  peak=4600, cyl=4, style='car',    seed=45,
    harmonics=9,  bright=1.35, pulse_decay=5,  pulse_mix=0.45, noise_mix=0.15, noise_hi=3500),
 'engine-luxury.ogg': dict(idle=660,  peak=3600, cyl=6, style='car',    seed=46,
    harmonics=8,  bright=1.6,  pulse_decay=3.5,pulse_mix=0.32, noise_mix=0.09, noise_hi=2600),
}

# ---------------------------------------------------------------- SFX
def stereo(mono, pan=0.0):
    gl, gr = pan_gains(pan)
    return np.stack([mono*gl, mono*gr], axis=1)

def horn(freqs, dur, beeps, gap=0.12, bright=1.4, noise_mix=0.0, seed=7):
    rng = np.random.default_rng(seed)
    total = beeps*dur + (beeps-1)*gap + 0.08
    buf = np.zeros((int(total*SR), 2))
    for b in range(beeps):
        n = int(dur*SR); t = np.arange(n)/SR
        y = np.zeros(n)
        for f in freqs:
            for h in range(1, 7):
                y += np.sin(2*np.pi*f*h*t) / h**bright
        if noise_mix:
            y += noise_mix*smooth(rng.standard_normal(n), 6)
        y *= env_adsr(n, 0.012, 0.04, 0.9, 0.05)
        add(buf, y, int(b*(dur+gap)*SR), 0, 0.8)
    return master_peak(buf, -5.5)

def metallic(freqs, dur, tau=0.25):
    n = int(dur*SR); t = np.arange(n)/SR; y = np.zeros(n)
    for f, a in freqs:
        y += a*np.sin(2*np.pi*f*t)*np.exp(-t/tau)
    return y

def make_sfx(name):
    rng = np.random.default_rng(abs(hash(name)) % 10000)
    if name == 'horn-motor.ogg': return horn([392, 494], 0.28, 2, bright=1.3, seed=51)
    if name == 'horn-car.ogg':   return horn([370, 440], 0.55, 1, bright=1.5, seed=52)
    if name == 'horn-truck.ogg': return horn([185, 233], 0.95, 1, bright=1.1, noise_mix=0.25, seed=53)
    if name == 'whistle.ogg':
        buf = np.zeros((int(1.15*SR), 2))
        for start, dur in [(0.0, 0.32), (0.48, 0.55)]:
            n = int(dur*SR); t = np.arange(n)/SR
            trill = 0.72 + 0.28*np.sin(2*np.pi*31*t)          # pea-whistle flutter
            f = 2350 + 90*np.sin(2*np.pi*31*t)
            y = (np.sin(2*np.pi*np.cumsum(f)/SR)
                 + 0.18*np.sin(4*np.pi*np.cumsum(f)/SR)) * trill
            y += 0.10*smooth(rng.standard_normal(n), 2)
            add(buf, y*env_adsr(n, 0.015, 0.03, 0.9, 0.05), int(start*SR), 0, 0.75)
        return master_peak(buf, -6.0)
    if name == 'tire-screech.ogg':
        dur = 1.5; n = int(dur*SR); t = np.arange(n)/SR
        f = 950 + 500*np.sin(np.pi*t/dur) + 60*np.sin(2*np.pi*13*t)
        ph = 2*np.pi*np.cumsum(f)/SR
        noise = filtered_noise(n, 700, 4200, rng, slope=-0.2)
        y = (0.65*np.sin(ph) + 0.3*np.sin(2*ph) + 0.55*noise)
        y *= env_adsr(n, 0.06, 0.15, 0.85, 0.35)
        buf = np.stack([y, np.roll(y, 53)*0.95], axis=1)
        return master_peak(buf, -5.5)
    if name == 'coin.ogg':
        buf = np.zeros((int(0.85*SR), 2))
        add(buf, metallic([(2093,0.7),(2637,0.5),(3136,0.3),(4186,0.18)], 0.8, 0.16), 0, -0.1, 0.8)
        add(buf, metallic([(1568,0.6),(2093,0.45),(2637,0.25)], 0.7, 0.20), int(0.09*SR), 0.15, 0.8)
        return master_peak(buf, -3.0)
    if name == 'tip.ogg':
        buf = np.zeros((int(1.5*SR), 2))
        notes = [1319, 1568, 2093, 2637]
        for i, f in enumerate(notes):
            add(buf, metallic([(f,0.7),(f*1.5,0.35),(f*2,0.2)], 1.0, 0.30),
                int(i*0.11*SR), -0.3+0.2*i, 0.75)
        add(buf, metallic([(3136,0.4),(4186,0.3),(5274,0.2)], 0.9, 0.35), int(0.5*SR), 0.2, 0.6)
        return master_peak(buf, -3.0)
    if name == 'fail.ogg':
        buf = np.zeros((int(1.7*SR), 2))
        for i, m in enumerate([58, 57, 56, 53]):   # descending "wah wah wah waaah"
            dur = 0.32 if i < 3 else 0.72
            n = int(dur*SR); t = np.arange(n)/SR
            f = midi(m) * (1 - 0.05*t/dur)
            ph = 2*np.pi*np.cumsum(f)/SR
            y = sum(np.sin(h*ph)/h**1.3 for h in range(1, 7))
            y *= env_adsr(n, 0.03, 0.08, 0.8, 0.12)
            add(buf, y, int(i*0.3*SR), 0, 0.7)
        return master_peak(buf, -4.5)
    if name == 'pop.ogg':
        n = int(0.28*SR); t = np.arange(n)/SR
        f = 620*np.exp(-t*26) + 140
        y = np.sin(2*np.pi*np.cumsum(f)/SR) * env_decay(n, 0.055, 0.001)
        return master_peak(stereo(y), -2.5)
    if name == 'event-fanfare.ogg':
        buf = np.zeros((int(2.6*SR), 2))
        seq = [(0.0,[60,64,67]),(0.22,[60,64,67]),(0.44,[65,69,72]),
               (0.72,[67,71,74]),(1.05,[72,76,79])]
        for st, chord in seq:
            dur = 0.5 if st < 1.0 else 1.4
            for cm in chord:
                add(buf, tone(midi(cm), dur, 'brass'), int(st*SR), 0.1, 0.30)
            add(buf, drum('snare', rng), int(st*SR), 0, 0.25)
        add(buf, drum('kick', rng), int(1.05*SR), 0, 0.5)
        for i in range(6):  # kendang celebration roll
            add(buf, drum('kendang_tak' if i % 2 else 'ketipung', rng),
                int((1.25+i*0.13)*SR), -0.4+0.16*i, 0.35)
        add(buf, metallic([(2093,0.35),(2637,0.3),(3136,0.25)], 1.2, 0.4), int(1.05*SR), 0.3, 0.5)
        return master_peak(buf, -2.5)
    if name == 'cash-register.ogg':
        buf = np.zeros((int(1.8*SR), 2))
        # drawer slide + keys clatter
        n = int(0.4*SR)
        y = smooth(rng.standard_normal(n), 10)*env_adsr(n, 0.03, 0.1, 0.6, 0.15)
        add(buf, y, 0, -0.2, 0.5)
        for i in range(7):
            nn = int(0.05*SR)
            add(buf, rng.standard_normal(nn)*env_decay(nn, 0.012, 0.0005),
                int((0.05+i*0.045)*SR), rng.uniform(-0.4, 0.4), 0.25)
        # ka-ching bell
        add(buf, metallic([(1568,0.65),(2093,0.5),(2637,0.35),(3520,0.2)], 1.3, 0.35),
            int(0.42*SR), 0.15, 0.85)
        # coins dropping into drawer
        for i in range(5):
            add(buf, metallic([(rng.uniform(2400,3600),0.5),(rng.uniform(3600,4800),0.3)], 0.5, 0.09),
                int((0.62+i*0.13)*SR), rng.uniform(-0.5, 0.5), 0.5)
        return master_peak(buf, -2.5)
    if name == 'footsteps.ogg':
        buf = np.zeros((int(2.6*SR), 2))
        for i in range(7):
            n = int(0.22*SR); t = np.arange(n)/SR
            thump = np.sin(2*np.pi*(95*np.exp(-t*30)+48)*t) * env_decay(n, 0.05, 0.001)
            scuff = smooth(rng.standard_normal(n), 18) * env_decay(n, 0.045, 0.004)
            add(buf, thump*0.8 + scuff*1.1, int(i*0.36*SR),
                -0.35 if i % 2 == 0 else 0.35, 0.8)
        return master_peak(buf, -3.0)
    if name == 'rain-hit.ogg':
        dur = 3.0; n = int(dur*SR); buf = np.zeros((n, 2))
        for ch in range(2):
            buf[:, ch] += 0.10*filtered_noise(n, 400, 8000, rng, slope=-0.6)
        for i in range(420):   # drops hammering a zinc awning
            st = int(rng.uniform(0, dur-0.15)*SR)
            nn = int(rng.uniform(0.03, 0.1)*SR); tt = np.arange(nn)/SR
            f = rng.uniform(900, 2600)
            y = (np.sin(2*np.pi*f*tt) + 0.4*np.sin(2*np.pi*f*2.7*tt)) \
                * env_decay(nn, rng.uniform(0.012, 0.03), 0.0005)
            add(buf, y, st, rng.uniform(-1, 1), rng.uniform(0.05, 0.16))
        for i in range(10):    # bigger splashes in a puddle
            st = int(rng.uniform(0, dur-0.3)*SR); nn = int(0.18*SR)
            y = smooth(rng.standard_normal(nn), 8)*env_decay(nn, 0.05, 0.002)
            add(buf, y, st, rng.uniform(-0.8, 0.8), 0.35)
        # fade edges so it can loop under rain ambience
        xf = int(0.25*SR); w = np.linspace(0, 1, xf)[:, None]
        buf[:xf] *= w; buf[-xf:] *= (1-w)
        return master_peak(buf, -3.0)
    raise ValueError(name)

SFX = ['horn-motor.ogg','horn-car.ogg','horn-truck.ogg','whistle.ogg',
       'tire-screech.ogg','coin.ogg','tip.ogg','fail.ogg','pop.ogg',
       'event-fanfare.ogg','cash-register.ogg','footsteps.ogg','rain-hit.ogg']

# ---------------------------------------------------------------- NPC voice-like
def formant_voice(syllables, base_f0, seed):
    """Synthetic formant 'voice' — expressive gibberish, not intelligible speech.
    syllables: [(dur, f0_start_mult, f0_end_mult, (F1,F2,F3), gain), ...]"""
    rng = np.random.default_rng(seed)
    total = sum(s[0] for s in syllables) + 0.12
    buf = np.zeros((int(total*SR), 2)); pos = 0.03
    for dur, m0, m1, formants, gain in syllables:
        n = int(dur*SR); t = np.arange(n)/SR
        f0 = base_f0*np.linspace(m0, m1, n)*(1+0.012*np.sin(2*np.pi*5.5*t))
        ph = 2*np.pi*np.cumsum(f0)/SR
        y = np.zeros(n)
        for h in range(1, 40):
            fh = h*np.mean(f0)
            if fh > 6000: break
            w = 0.0
            for F, bw, a in zip(formants, (90, 120, 180), (1.0, 0.55, 0.28)):
                w += a*np.exp(-((fh-F)**2)/(2*bw**2))
            y += w*np.sin(h*ph + rng.uniform(0, 0.4)) / h**0.35
        y += 0.05*smooth(rng.standard_normal(n), 4)   # breath
        y *= env_adsr(n, 0.025, 0.05, 0.85, 0.05)
        add(buf, y, int(pos*SR), 0, gain)
        pos += dur
    return master_peak(buf, -4.5)

A  = (730, 1090, 2440); E = (530, 1840, 2480); I = (270, 2290, 3010)
O  = (570, 840, 2410);  U = (300, 870, 2240);  EH = (610, 1720, 2600)
NPC = {
 # cheerful two-syllable greeting, rising
 'npc-halo.ogg':    ([(0.20,1.0,1.12,A,0.9),(0.30,1.12,1.28,O,1.0)], 165, 61),
 # warm three-syllable thanks, gentle fall
 'npc-makasih.ogg': ([(0.16,1.05,1.0,A,0.85),(0.16,1.0,0.97,A,0.9),(0.34,1.02,0.82,I,1.0)], 185, 62),
 # complaining "too expensive" — nasal, questioning rise then drop
 'npc-mahal.ogg':   ([(0.22,0.95,1.05,A,0.95),(0.42,1.18,0.78,A,1.0)], 140, 63),
 # panicked runaway — fast descending shouts + breath
 'npc-kabur.ogg':   ([(0.13,1.35,1.15,A,1.0),(0.13,1.25,1.02,U,1.0),
                      (0.16,1.15,0.85,EH,0.9),(0.22,0.95,0.7,O,0.7)], 175, 64),
 # delighted tip reaction — bright rising arpeggio of syllables
 'npc-tip.ogg':     ([(0.14,1.1,1.25,E,0.9),(0.16,1.3,1.5,I,1.0),(0.34,1.55,1.35,A,1.0)], 210, 65),
}

# ---------------------------------------------------------------- main
def main():
    wanted = sys.argv[1:]
    def want(name): return not wanted or name in wanted
    total = 0
    for name, cfg in MUSIC.items():
        if want(name): total += encode(make_music(cfg), name, 160)
    for kind in ('day', 'night', 'rain'):
        name = f'ambience-{kind}.ogg'
        if want(name): total += encode(make_ambience(kind, 110.0), name, 160)
    for name, cfg in ENGINES.items():
        if want(name): total += encode(make_engine(cfg, 16.0), name, 128)
    for name in SFX:
        if want(name): total += encode(make_sfx(name), name, 128)
    for name, (syl, f0, seed) in NPC.items():
        if want(name): total += encode(formant_voice(syl, f0, seed), name, 96)
    print(f"TOTAL generated this run: {total/1024/1024:.2f} MiB")

if __name__ == '__main__':
    main()
