#!/usr/bin/env python3
"""Kang Parkir Simulator v4 — original synthesized audio (no samples).

Output: ../public/assets/v4/audio/*.ogg
Reuses synth engine (instruments, music sequencer, engines, formant voice)
from generate_audio.py (v3) with new compositions/arrangements/ambiences.
Usage: python3 generate_audio_v4.py [name ...]   # default: all
"""
import importlib.util, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
_spec = importlib.util.spec_from_file_location("aud_v3", os.path.join(HERE, "generate_audio.py"))
a = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(a)
a.OUT = os.path.join(ROOT, "public", "assets", "v4", "audio")  # redirect encode()
SR = a.SR
add, tone, drum, midi = a.add, a.tone, a.drum, a.midi
filtered_noise, master, master_peak = a.filtered_noise, a.master, a.master_peak
env_adsr, env_decay, smooth = a.env_adsr, a.env_decay, a.smooth
chirp, passing_vehicle, horn, metallic, stereo = a.chirp, a.passing_vehicle, a.horn, a.metallic, a.stereo
encode = a.encode

# new lead motifs (original) registered into the v3 sequencer
a.MOTIFS.update({
 'menu2_a': [(0,2,3),(4,4,2),(6,5,2),(8,4,3),(12,2,4)],
 'menu2_b': [(0,5,2),(2,4,2),(4,2,3),(8,4,2),(10,5,2),(12,7,4)],
 'menu2_c': [(0,7,3),(4,5,2),(6,4,2),(8,5,4),(12,4,4)],
 'menu2_d': [(0,4,2),(2,2,2),(4,1,3),(8,2,2),(10,4,2),(12,5,4)],
 'shift2_a':[(0,9,2),(2,7,1),(3,9,2),(6,11,2),(8,9,2),(10,7,2),(12,5,2),(14,7,2)],
 'shift2_b':[(0,7,2),(3,9,2),(6,11,3),(10,9,2),(12,7,2),(14,5,2)],
 'shift2_c':[(0,12,3),(4,11,2),(6,9,2),(8,11,2),(11,9,2),(14,7,2)],
 'shift2_d':[(0,5,2),(2,7,2),(4,9,3),(8,7,2),(10,5,2),(12,4,2),(14,5,2)],
 'event2_a':[(0,11,2),(2,11,1),(3,12,2),(6,14,2),(8,12,2),(10,11,2),(12,9,2),(14,11,2)],
 'event2_b':[(0,14,3),(4,12,2),(6,11,2),(8,12,2),(10,14,2),(12,16,4)],
 'event2_c':[(0,9,1),(1,11,1),(2,12,2),(4,11,2),(6,9,2),(8,7,2),(10,9,2),(12,11,4)],
 'event2_d':[(0,12,2),(2,11,2),(4,9,2),(6,7,2),(8,9,2),(10,11,2),(12,12,4)],
})

MUSIC2 = {
 # G major, suling lead, relaxed menu (48 bars @104bpm = 110.8 s)
 'music-menu2.ogg': dict(bpm=104, bars=48, seed=111, base=67,
    scale=[0,2,4,7,9], lead='suling', koplo=False, harmony=True, brass=False,
    prog=[(55,[55,59,62]), (52,[52,55,59]), (48,[48,52,55]), (50,[50,54,57])],
    motifs=['menu2_a','menu2_b','menu2_c','menu2_d'],
    pad=0.10, stab=0.07, arp=0.10, bass=0.33, kick=0.48, snare=0.27, hat=0.10,
    kendang=0.24, lead_gain=0.34, rms=-15.0),
 # A minor dangdut shift groove (56 bars @122bpm = 110.2 s)
 'music-shift2.ogg': dict(bpm=122, bars=56, seed=122, base=64,
    scale=[0,2,3,5,7,8,10], lead='accordion', koplo=True, harmony=True, brass=False,
    prog=[(57,[57,60,64]), (53,[53,57,60]), (55,[55,59,62]), (52,[52,56,59])],
    motifs=['shift2_a','shift2_b','shift2_c','shift2_d'],
    pad=0.08, stab=0.10, arp=0.11, bass=0.40, kick=0.62, snare=0.36, hat=0.12,
    kendang=0.35, lead_gain=0.30, rms=-14.0),
 # F# minor koplo event party (64 bars @138bpm = 111.3 s)
 'music-event2.ogg': dict(bpm=138, bars=64, seed=133, base=66,
    scale=[0,2,3,5,7,9,10], lead='accordion', koplo=True, harmony=True, brass=True,
    prog=[(54,[54,57,61]), (50,[50,54,57]), (57,[57,61,64]), (52,[52,56,59])],
    motifs=['event2_a','event2_b','event2_c','event2_d'],
    pad=0.07, stab=0.11, arp=0.12, bass=0.42, kick=0.66, snare=0.40, hat=0.13,
    kendang=0.38, lead_gain=0.30, rms=-13.5),
}

ENGINES2 = {  # same vehicle classes, different tuning/character from v3
 'engine-matic2.ogg':  dict(idle=1650, peak=6800, cyl=1, style='cvt',    seed=141,
    harmonics=10, bright=1.15, pulse_decay=8,  pulse_mix=0.50, noise_mix=0.18, noise_hi=5000),
 'engine-bebek2.ogg':  dict(idle=1450, peak=8400, cyl=1, style='gears',  seed=142,
    harmonics=12, bright=0.98, pulse_decay=11, pulse_mix=0.78, noise_mix=0.21, noise_hi=6500),
 'engine-sport2.ogg':  dict(idle=1800, peak=12400, cyl=2, style='blips', seed=143,
    harmonics=14, bright=0.80, pulse_decay=10, pulse_mix=0.68, noise_mix=0.27, noise_hi=9800,
    crackle=True),
 'engine-ojek2.ogg':   dict(idle=1180, peak=5900, cyl=1, style='rattly', seed=144,
    harmonics=11, bright=1.05, pulse_decay=13, pulse_mix=0.88, noise_mix=0.24, noise_hi=5200,
    wobble=0.06, rattle=0.19, crackle=True),
 'engine-car2.ogg':    dict(idle=760,  peak=5100, cyl=4, style='car',    seed=145,
    harmonics=9,  bright=1.28, pulse_decay=5.5, pulse_mix=0.48, noise_mix=0.16, noise_hi=3800),
 'engine-luxury2.ogg': dict(idle=600,  peak=3300, cyl=6, style='car',    seed=146,
    harmonics=8,  bright=1.7,  pulse_decay=3.2, pulse_mix=0.30, noise_mix=0.08, noise_hi=2400),
}

# ---------------------------------------------------------------- helpers
def voice_blip(dur, f0a, f0b, formants, rng, gain=1.0):
    """One formant syllable (raw, for embedding in ambience)."""
    n = max(64, int(dur*SR)); t = np.arange(n)/SR
    f0 = np.linspace(f0a, f0b, n) * (1 + 0.012*np.sin(2*np.pi*5.5*t))
    ph = 2*np.pi*np.cumsum(f0)/SR
    y = np.zeros(n)
    for h in range(1, 36):
        fh = h*np.mean(f0)
        if fh > 5500: break
        w = sum(amp*np.exp(-((fh-F)**2)/(2*bw**2))
                for F, bw, amp in zip(formants, (90, 120, 180), (1.0, 0.55, 0.28)))
        y += w*np.sin(h*ph + rng.uniform(0, 0.4)) / h**0.4
    y += 0.04*smooth(rng.standard_normal(n), 4)
    return y * env_adsr(n, 0.025, 0.05, 0.85, 0.05) * gain

VOWELS = [(730,1090,2440), (530,1840,2480), (270,2290,3010),
          (570,840,2410), (300,870,2240), (610,1720,2600)]

def murmur(buf, count, dur, rng, gain=0.05, f0_lo=110, f0_hi=230, pan_spread=0.9):
    """Distant crowd chatter: many short formant blips, lowpassed by gain."""
    for _ in range(count):
        st = rng.uniform(0, dur-1)
        f0 = rng.uniform(f0_lo, f0_hi)
        for j in range(int(rng.integers(2, 6))):
            d = rng.uniform(0.09, 0.20)
            sig = voice_blip(d, f0*rng.uniform(0.92, 1.08), f0*rng.uniform(0.85, 1.15),
                             VOWELS[int(rng.integers(0, len(VOWELS)))], rng)
            add(buf, smooth(sig, 6), int((st + j*rng.uniform(0.13, 0.22))*SR),
                rng.uniform(-pan_spread, pan_spread), gain*rng.uniform(0.6, 1.3))

def clink(buf, st, rng, gain=0.10, base=None):
    f = base or rng.uniform(2200, 4200)
    sig = metallic([(f, 0.6), (f*1.51, 0.35), (f*2.32, 0.2)], 0.5, rng.uniform(0.06, 0.16))
    add(buf, sig, int(st*SR), rng.uniform(-0.8, 0.8), gain)

def footsteps(buf, count, dur, rng, gain=0.10, pace=0.42):
    for _ in range(count):
        st = rng.uniform(0, dur-4); pan0 = rng.uniform(-0.7, 0.7)
        steps = int(rng.integers(5, 11))
        for i in range(steps):
            n = int(0.16*SR); t = np.arange(n)/SR
            thump = np.sin(2*np.pi*(90*np.exp(-t*30)+46)*t) * env_decay(n, 0.045, 0.001)
            scuff = smooth(rng.standard_normal(n), 16) * env_decay(n, 0.04, 0.004)
            add(buf, thump*0.7 + scuff, int((st + i*pace*rng.uniform(0.9, 1.1))*SR),
                pan0 + (0.18 if i % 2 else -0.18), gain*rng.uniform(0.7, 1.2))

def birds(buf, count, dur, rng, gain=0.06):
    for _ in range(count):
        st = rng.uniform(0, dur-2); pan = rng.uniform(-0.85, 0.85)
        bf = rng.uniform(2400, 4400)
        for j in range(int(rng.integers(2, 6))):
            add(buf, chirp(rng.uniform(0.08, 0.18), bf*rng.uniform(0.9, 1.15),
                           bf*rng.uniform(0.72, 1.32), rng),
                int((st + j*rng.uniform(0.15, 0.28))*SR), pan, gain*rng.uniform(0.5, 1.4))

def traffic_bed(buf, dur, rng, level=0.14, passes=14, motor_share=0.75):
    n = len(buf); t = np.arange(n)/SR
    for ch in range(2):
        buf[:, ch] += level*filtered_noise(n, 40, 520, rng, slope=-0.4)
        buf[:, ch] += level*0.32*filtered_noise(n, 500, 3000, rng, slope=-0.7)
    buf *= (0.86 + 0.14*np.sin(2*np.pi*3*t/dur))[:, None]
    for _ in range(passes):
        passing_vehicle(buf, rng.uniform(0, dur-6), rng.uniform(3, 5.5), rng,
                        'motor' if rng.random() < motor_share else 'car')

def distant_horns(buf, count, dur, rng, gain=0.035):
    for _ in range(count):
        st = int(rng.uniform(2, dur-3)*SR)
        f = float(rng.choice([349, 392, 440, 494]))
        nn = int(rng.uniform(0.22, 0.5)*SR); tt = np.arange(nn)/SR
        y = (np.sin(2*np.pi*f*tt) + 0.4*np.sin(2*np.pi*f*2*tt)) * env_adsr(nn, 0.02, 0.05, 0.8, 0.08)
        add(buf, y, st, rng.uniform(-0.75, 0.75), gain*rng.uniform(0.6, 1.5))

# ---------------------------------------------------------------- ambience
AMB_DUR = 64.0
def make_ambience2(kind, dur=AMB_DUR):
    n = int(dur*SR); buf = np.zeros((n, 2)); t = np.arange(n)/SR
    rng = np.random.default_rng(500 + abs(sum(ord(c) for c in kind)) * 17)
    if kind == 'gang':        # narrow alley: echoey, drips, cat, radio, rooster
        traffic_bed(buf, dur, rng, level=0.055, passes=6)
        murmur(buf, 26, dur, rng, gain=0.030)
        footsteps(buf, 8, dur, rng, gain=0.07, pace=0.48)
        for _ in range(46):   # drips from roofs into buckets
            st = rng.uniform(0, dur-1)
            clink(buf, st, rng, gain=rng.uniform(0.03, 0.09), base=rng.uniform(900, 1900))
            clink(buf, st+0.28, rng, gain=0.025, base=rng.uniform(800, 1500))  # echo
        for _ in range(5):    # cat meows (formant glides)
            st = rng.uniform(2, dur-3)
            sig = voice_blip(0.55, 620, 430, (900, 1400, 2600), rng)
            add(buf, sig, int(st*SR), rng.uniform(-0.6, 0.6), 0.055)
        for _ in range(3):    # distant rooster-ish crow
            st = rng.uniform(2, dur-4)
            for j, (f0a, f0b) in enumerate([(700, 980), (980, 1150), (900, 620)]):
                sig = voice_blip(0.30, f0a, f0b, (1100, 1800, 2900), rng)
                add(buf, smooth(sig, 3), int((st + j*0.34)*SR), rng.uniform(-0.5, 0.5), 0.040)
        # faint radio dangdut from a house: soft arpeggio + kendang ticks
        scale = [0, 2, 3, 5, 7, 8, 10]
        for bar in range(int(dur/2.0)):
            for s in range(8):
                deg = scale[(bar*2 + s) % len(scale)]
                add(buf, tone(midi(62+deg), 0.22, 'accordion'),
                    int((bar*2.0 + s*0.25)*SR), -0.55, 0.016)
            add(buf, drum('kendang_dum', rng), int((bar*2.0)*SR), -0.55, 0.030)
            add(buf, drum('kendang_tak', rng), int((bar*2.0 + 0.75)*SR), -0.5, 0.024)
        for _ in range(4):    # gate / fence clang
            clink(buf, rng.uniform(0, dur-1), rng, gain=0.07, base=rng.uniform(480, 760))
        return master(buf, rms_db=-22.0, peak_db=-3.0)
    if kind == 'pasar':       # market: dense murmur, vendor calls, scales, rustle
        traffic_bed(buf, dur, rng, level=0.07, passes=8)
        murmur(buf, 130, dur, rng, gain=0.052)
        for _ in range(16):   # vendor calls, brighter/nearer
            st = rng.uniform(0, dur-3); f0 = rng.uniform(170, 260); pan = rng.uniform(-0.8, 0.8)
            for j in range(int(rng.integers(3, 7))):
                sig = voice_blip(rng.uniform(0.13, 0.22), f0*1.12, f0*rng.uniform(0.9, 1.2),
                                 VOWELS[int(rng.integers(0, 3))], rng)
                add(buf, sig, int((st + j*0.20)*SR), pan, 0.075)
        for _ in range(26):   # plastic-bag rustle bursts
            nn = int(rng.uniform(0.12, 0.35)*SR)
            y = np.diff(np.concatenate([[0], rng.standard_normal(nn)]))
            y = smooth(y, 2) * env_adsr(nn, 0.02, 0.06, 0.6, 0.08)
            add(buf, y, int(rng.uniform(0, dur-1)*SR), rng.uniform(-0.9, 0.9), 0.05)
        for _ in range(18):   # chopping / crate thumps
            nn = int(0.10*SR); tt = np.arange(nn)/SR
            y = (np.sin(2*np.pi*(160*np.exp(-tt*40)+70)*tt)
                 + 0.6*smooth(rng.standard_normal(nn), 6)) * env_decay(nn, 0.03, 0.001)
            add(buf, y, int(rng.uniform(0, dur-1)*SR), rng.uniform(-0.8, 0.8), 0.11)
        for _ in range(10):   # scale / cash beeps
            nn = int(0.09*SR); tt = np.arange(nn)/SR
            y = np.sin(2*np.pi*2093*tt) * env_adsr(nn, 0.005, 0.02, 0.8, 0.03)
            add(buf, y, int(rng.uniform(0, dur-1)*SR), rng.uniform(-0.7, 0.7), 0.045)
        footsteps(buf, 10, dur, rng, gain=0.06)
        birds(buf, 10, dur, rng, gain=0.03)
        return master(buf, rms_db=-20.5, peak_db=-3.0)
    if kind == 'kampus':      # campus: birds, bikes, ball, distant chatter
        traffic_bed(buf, dur, rng, level=0.045, passes=5)
        birds(buf, 60, dur, rng, gain=0.055)
        murmur(buf, 44, dur, rng, gain=0.038, f0_lo=140, f0_hi=260)
        footsteps(buf, 12, dur, rng, gain=0.075, pace=0.40)
        for _ in range(9):    # bicycle bells
            st = rng.uniform(0, dur-2)
            for j in range(2):
                clink(buf, st + j*0.22, rng, gain=0.075, base=2637)
        for _ in range(22):   # basketball bounces
            nn = int(0.14*SR); tt = np.arange(nn)/SR
            y = np.sin(2*np.pi*(120*np.exp(-tt*26)+52)*tt) * env_decay(nn, 0.05, 0.001)
            add(buf, y, int(rng.uniform(0, dur-1)*SR), rng.uniform(-0.6, 0.6), 0.10)
        for _ in range(3):    # distant announcement chime (two soft tones)
            st = rng.uniform(4, dur-6)
            for j, f in enumerate((784, 587)):
                nn = int(0.7*SR); tt = np.arange(nn)/SR
                y = (np.sin(2*np.pi*f*tt) + 0.3*np.sin(2*np.pi*f*2*tt)) * env_decay(nn, 0.30, 0.01)
                add(buf, y, int((st + j*0.55)*SR), 0.3, 0.045)
        for ch in range(2):   # leaves / wind
            buf[:, ch] += 0.045*filtered_noise(n, 300, 1700, rng, slope=-0.5) \
                          * (0.6 + 0.4*np.sin(2*np.pi*5*t/dur + ch))
        return master(buf, rms_db=-21.5, peak_db=-3.0)
    if kind == 'masjid':      # calm: water, birds, wind, soft steps (no call synth)
        traffic_bed(buf, dur, rng, level=0.035, passes=4)
        birds(buf, 44, dur, rng, gain=0.045)
        for ch in range(2):   # gentle wind in trees
            buf[:, ch] += 0.05*filtered_noise(n, 260, 1500, rng, slope=-0.55) \
                          * (0.55 + 0.45*np.sin(2*np.pi*4*t/dur + ch*1.7))
        for _ in range(90):   # wudu water splashes / drips
            st = rng.uniform(0, dur-0.5)
            nn = int(rng.uniform(0.05, 0.16)*SR)
            y = smooth(rng.standard_normal(nn), 10) * env_adsr(nn, 0.01, 0.04, 0.6, 0.05)
            add(buf, y, int(st*SR), rng.uniform(-0.7, 0.7), rng.uniform(0.03, 0.08))
            if rng.random() < 0.4:
                clink(buf, st + 0.12, rng, gain=0.03, base=rng.uniform(1500, 2600))
        footsteps(buf, 6, dur, rng, gain=0.045, pace=0.55)   # unhurried steps
        murmur(buf, 10, dur, rng, gain=0.020)                # very soft greetings
        for _ in range(5):    # distant clock / bell-like soft tone
            clink(buf, rng.uniform(2, dur-2), rng, gain=0.035, base=1046)
        return master(buf, rms_db=-23.0, peak_db=-3.0)
    if kind == 'warkop':      # coffee stall night: cups, kettle, guitar, chatter
        traffic_bed(buf, dur, rng, level=0.06, passes=9)
        murmur(buf, 62, dur, rng, gain=0.045)
        for _ in range(34):   # cup / spoon / saucer clinks
            clink(buf, rng.uniform(0, dur-1), rng, gain=rng.uniform(0.04, 0.11))
        for _ in range(12):   # spoon stirring circles
            st = rng.uniform(0, dur-2)
            for j in range(5):
                clink(buf, st + j*0.16, rng, gain=0.035, base=rng.uniform(3200, 4600))
        for _ in range(4):    # kettle coming to boil: rising hiss + faint whistle
            st = rng.uniform(2, dur-8); nn = int(4.5*SR); tt = np.arange(nn)/SR
            hiss = filtered_noise(nn, 1800, 8000, rng, slope=-0.4) * np.linspace(0.1, 0.8, nn)
            add(buf, hiss, int(st*SR), -0.4, 0.05)
            f = 1500 + 500*(tt/4.5)
            wh = np.sin(2*np.pi*np.cumsum(f)/SR) * env_adsr(nn, 2.6, 0.6, 0.7, 0.7)
            add(buf, wh, int(st*SR), -0.4, 0.028)
        # original acoustic-guitar-ish plucked chord loop (gambus voice, soft)
        chords = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]]
        for bar in range(int(dur/3.2)):
            chord = chords[bar % 4]
            for s in range(8):
                cm = chord[s % 3] + (12 if s >= 4 else 0)
                add(buf, tone(midi(cm), 0.42, 'gambus'),
                    int((bar*3.2 + s*0.4)*SR), 0.5, 0.045)
        for _ in range(8):    # laughter blips
            st = rng.uniform(0, dur-2); f0 = rng.uniform(200, 300)
            for j in range(int(rng.integers(3, 6))):
                sig = voice_blip(0.09, f0*1.25, f0*0.95, (730, 1090, 2440), rng)
                add(buf, sig, int((st + j*0.14)*SR), rng.uniform(-0.7, 0.7), 0.05)
        distant_horns(buf, 4, dur, rng, gain=0.03)
        return master(buf, rms_db=-21.0, peak_db=-3.0)
    if kind == 'rushhour':    # dense traffic, horns, whistle, brakes
        traffic_bed(buf, dur, rng, level=0.20, passes=34, motor_share=0.62)
        distant_horns(buf, 42, dur, rng, gain=0.06)
        for _ in range(10):   # nearer horn blasts
            st = rng.uniform(0, dur-2)
            f = float(rng.choice([370, 415, 466, 523]))
            nn = int(rng.uniform(0.25, 0.6)*SR); tt = np.arange(nn)/SR
            y = sum(np.sin(2*np.pi*f*h*tt)/h**1.4 for h in range(1, 6)) \
                * env_adsr(nn, 0.012, 0.04, 0.9, 0.05)
            add(buf, y, int(st*SR), rng.uniform(-0.8, 0.8), 0.11)
        for _ in range(7):    # kang parkir whistle bursts
            st = rng.uniform(0, dur-2)
            for j in range(int(rng.integers(2, 4))):
                nn = int(0.20*SR); tt = np.arange(nn)/SR
                trill = 0.72 + 0.28*np.sin(2*np.pi*31*tt)
                f = 2350 + 90*np.sin(2*np.pi*31*tt)
                y = np.sin(2*np.pi*np.cumsum(f)/SR) * trill * env_adsr(nn, 0.015, 0.03, 0.9, 0.05)
                add(buf, y, int((st + j*0.34)*SR), rng.uniform(-0.4, 0.4), 0.055)
        for _ in range(6):    # brake squeals
            nn = int(rng.uniform(0.5, 1.0)*SR); tt = np.arange(nn)/SR
            f = 1300 + 500*np.sin(np.pi*tt/(nn/SR))
            y = (0.6*np.sin(2*np.pi*np.cumsum(f)/SR)
                 + 0.4*filtered_noise(nn, 900, 4200, rng)) * env_adsr(nn, 0.05, 0.12, 0.8, 0.25)
            add(buf, y, int(rng.uniform(0, dur-2)*SR), rng.uniform(-0.8, 0.8), 0.06)
        murmur(buf, 30, dur, rng, gain=0.035)
        return master(buf, rms_db=-19.5, peak_db=-3.0)
    raise ValueError(kind)

AMBIENCE2 = ['gang', 'pasar', 'kampus', 'masjid', 'warkop', 'rushhour']

# ---------------------------------------------------------------- SFX / events
def pa_announcement(syllables, base_f0, seed, chime=(784, 587)):
    """Minimarket PA: ding-dong chime + formant voice + hall echo."""
    rng = np.random.default_rng(seed)
    voice = a.formant_voice(syllables, base_f0, seed)          # stereo, mastered
    total = 1.35 + len(voice)/SR + 0.9
    buf = np.zeros((int(total*SR), 2))
    for j, f in enumerate(chime):
        nn = int(0.85*SR); tt = np.arange(nn)/SR
        y = (np.sin(2*np.pi*f*tt) + 0.35*np.sin(2*np.pi*f*2*tt)
             + 0.12*np.sin(2*np.pi*f*3*tt)) * env_decay(nn, 0.34, 0.008)
        add(buf, y, int((0.05 + j*0.55)*SR), 0, 0.42)
    start = int(1.30*SR)
    seg = voice * 0.85
    buf[start:start+len(seg)] += seg
    for delay, g in [(0.17, 0.30), (0.34, 0.17), (0.55, 0.08)]:  # PA hall echo
        d = int(delay*SR)
        buf[start+d:start+d+len(seg)] += seg * g
    # slight PA band-limit feel
    buf = np.stack([smooth(buf[:, 0], 3), smooth(buf[:, 1], 3)], axis=1)
    return master_peak(buf, -3.5)

A_, E_, I_, O_, U_, EH_ = a.A, a.E, a.I, a.O, a.U, a.EH
NPC2 = {
 # calm "sabar ya" — slow, low, gentle fall
 'npc-sabar.ogg':    ([(0.24,1.0,0.96,A_,0.9),(0.26,0.98,0.94,A_,0.9),(0.44,0.96,0.80,A_,1.0)], 128, 161),
 # hurried "buruan!" — fast, high, clipped
 'npc-buru.ogg':     ([(0.11,1.30,1.42,U_,1.0),(0.11,1.42,1.30,A_,1.0),(0.13,1.34,1.10,A_,1.0),
                       (0.16,1.18,0.92,EH_,0.9)], 196, 162),
 # regular customer, warm familiar greeting
 'npc-langganan.ogg':([(0.17,1.06,1.14,EH_,0.9),(0.17,1.14,1.08,A_,0.95),(0.20,1.08,1.16,A_,0.95),
                       (0.38,1.14,0.92,O_,1.0)], 172, 163),
 # rival attendant, teasing descending taunt
 'npc-saingan.ogg':  ([(0.20,1.18,1.05,E_,0.95),(0.20,1.05,0.94,E_,0.95),(0.42,0.98,0.72,A_,1.0)], 150, 164),
}
ANNOUNCE = {
 # "perhatian, promo hari ini..."-shaped formant phrase (not intelligible speech)
 'announcement-mart.ogg': (
    [(0.20,1.0,1.06,EH_,0.9),(0.18,1.06,1.02,A_,0.9),(0.18,1.02,1.0,I_,0.9),(0.30,1.0,0.90,A_,0.95),
     (0.18,1.02,1.10,O_,0.9),(0.18,1.10,1.06,O_,0.9),(0.34,1.04,0.86,A_,1.0)], 188, 171, (784, 587)),
 'announcement-promo.ogg': (
    [(0.17,1.08,1.18,O_,0.95),(0.17,1.18,1.10,O_,0.95),(0.24,1.12,1.24,A_,1.0),
     (0.17,1.10,1.04,E_,0.9),(0.17,1.04,1.12,I_,0.9),(0.40,1.14,0.88,A_,1.0)], 205, 172, (880, 659)),
}

def make_sfx2(name):
    rng = np.random.default_rng(700 + abs(sum(ord(c) for c in name)) * 13)
    if name == 'horn-motor2.ogg': return horn([440, 554], 0.22, 3, gap=0.09, bright=1.25, seed=151)
    if name == 'horn-car2.ogg':   return horn([415, 523], 0.42, 2, gap=0.16, bright=1.45, seed=152)
    if name == 'razia-sirene.ogg':
        dur = 9.0; n = int(dur*SR); t = np.arange(n)/SR
        # distant wail siren approaching then receding + traffic + whistle + radio
        wail = 0.5 + 0.5*np.sin(2*np.pi*0.55*t)
        f = 720 + 560*wail
        ph = 2*np.pi*np.cumsum(f)/SR
        env = np.sin(np.pi*np.clip(t/dur, 0, 1)) ** 1.4
        y = (np.sin(ph) + 0.35*np.sin(2*ph)) * env
        pan = np.linspace(-0.7, 0.7, n)
        buf = np.stack([y*np.cos((pan+1)*math.pi/4), y*np.sin((pan+1)*math.pi/4)], axis=1) * 0.5
        traffic_bed(buf, dur, rng, level=0.10, passes=4)
        for st in (2.2, 4.6):   # officer whistle
            for j in range(2):
                nn = int(0.24*SR); tt = np.arange(nn)/SR
                trill = 0.72 + 0.28*np.sin(2*np.pi*31*tt)
                yy = np.sin(2*np.pi*(2350 + 90*np.sin(2*np.pi*31*tt))*tt) * trill \
                     * env_adsr(nn, 0.015, 0.03, 0.9, 0.05)
                add(buf, yy, int((st + j*0.38)*SR), 0.2, 0.16)
        for st in (6.4, 6.75):  # radio squelch beeps
            nn = int(0.09*SR); tt = np.arange(nn)/SR
            yy = np.sin(2*np.pi*1568*tt) * env_adsr(nn, 0.004, 0.02, 0.8, 0.03)
            add(buf, yy, int(st*SR), -0.3, 0.14)
            nn2 = int(0.16*SR)
            add(buf, smooth(rng.standard_normal(nn2), 3) * env_adsr(nn2, 0.01, 0.04, 0.7, 0.05),
                int((st+0.12)*SR), -0.3, 0.07)
        return master(buf, rms_db=-16.0, peak_db=-2.5)
    if name == 'mobil-mogok.ogg':
        dur = 7.0; buf = np.zeros((int(dur*SR), 2))
        # three starter-crank attempts, sputtering catch, then die + hazard clicks
        for attempt, st in enumerate((0.2, 2.0, 3.9)):
            nn = int(1.15*SR); tt = np.arange(nn)/SR
            crank_f = 9 + attempt*1.5
            gate = (np.sin(2*np.pi*crank_f*tt) > -0.2).astype(float)
            gate = smooth(gate, 300)
            f = 68 + 26*np.sin(2*np.pi*crank_f*tt)
            y = (np.sin(2*np.pi*np.cumsum(f)/SR) + 0.6*np.sin(4*np.pi*np.cumsum(f)/SR))
            y = y * gate * env_adsr(nn, 0.05, 0.15, 0.85, 0.25)
            y += 0.35*smooth(rng.standard_normal(nn), 22) * gate
            add(buf, y, int(st*SR), 0, 0.55)
            if attempt == 2:   # brief sputtering run then stall
                nn2 = int(1.5*SR); tt2 = np.arange(nn2)/SR
                rpm = 900*np.exp(-tt2*1.6) + 260
                fire = rpm/60*2
                ph = 2*np.pi*np.cumsum(fire)/SR
                frac = (ph/(2*np.pi)) % 1.0
                y2 = (np.exp(-frac*6) - 0.3) * env_adsr(nn2, 0.04, 0.3, 0.7, 0.55)
                y2 *= (0.6 + 0.4*np.sin(2*np.pi*13*tt2))
                add(buf, y2, int((st+1.18)*SR), 0, 0.5)
        for i in range(6):     # hazard relay clicks after stall
            nn = int(0.03*SR)
            add(buf, rng.standard_normal(nn)*env_decay(nn, 0.008, 0.0005),
                int((5.1 + i*0.32)*SR), 0.25, 0.30)
        clink(buf, 6.55, rng, gain=0.16, base=620)   # hood clang
        return master_peak(buf, -3.0)
    if name == 'hujan-deras.ogg':
        dur = 24.0; n = int(dur*SR); buf = np.zeros((n, 2)); t = np.arange(n)/SR
        for ch in range(2):
            buf[:, ch] += 0.42*filtered_noise(n, 300, 11000, rng, slope=-0.5)
            buf[:, ch] += 0.20*filtered_noise(n, 55, 700, rng, slope=-0.3)
            buf[:, ch] += 0.16*filtered_noise(n, 900, 5200, rng, slope=-0.65)  # zinc roof
        buf *= (0.86 + 0.14*np.sin(2*np.pi*5*t/dur))[:, None]
        for _ in range(5200):  # droplet patter (wraps = loop-safe)
            st = int(rng.uniform(0, dur)*SR)
            nn = int(rng.uniform(0.014, 0.045)*SR); tt = np.arange(nn)/SR
            f = rng.uniform(1100, 4600)
            y = np.sin(2*np.pi*f*tt)*env_decay(nn, 0.007, 0.0005)
            add(buf, y, st, rng.uniform(-1, 1), rng.uniform(0.02, 0.075))
        for _ in range(46):    # gutter drips + puddle splashes
            st = rng.uniform(0, dur-0.5)
            clink(buf, st, rng, gain=rng.uniform(0.05, 0.11), base=rng.uniform(700, 1600))
            nn = int(0.16*SR)
            add(buf, smooth(rng.standard_normal(nn), 8)*env_decay(nn, 0.045, 0.002),
                int((st+0.2)*SR), rng.uniform(-0.8, 0.8), 0.16)
        for _ in range(3):     # thunder
            st = int(rng.uniform(1, dur-6)*SR); nn = int(rng.uniform(3.0, 5.0)*SR)
            y = filtered_noise(nn, 28, 240, rng, slope=-0.5) * env_adsr(nn, 0.45, 0.9, 0.55, 1.6)
            add(buf, y, st, rng.uniform(-0.4, 0.4), 0.30)
        passing_vehicle(buf, 5.0, 5.5, rng, 'car')     # wet-road pass
        passing_vehicle(buf, 16.0, 5.0, rng, 'motor')
        return master(buf, rms_db=-18.5, peak_db=-3.0)
    if name == 'vip-fanfare.ogg':
        buf = np.zeros((int(4.2*SR), 2))
        seq = [(0.0,[57,61,64]),(0.24,[57,61,64]),(0.48,[62,66,69]),
               (0.80,[64,68,71]),(1.20,[69,73,76]),(1.95,[69,73,76,81])]
        for st, chord in seq:
            dur_n = 0.55 if st < 1.2 else (0.8 if st < 1.95 else 2.0)
            for cm in chord:
                add(buf, tone(midi(cm), dur_n, 'brass'), int(st*SR), 0.08, 0.27)
            add(buf, drum('snare', rng), int(st*SR), -0.1, 0.22)
        add(buf, drum('kick', rng), int(1.20*SR), 0, 0.55)
        add(buf, drum('kick', rng), int(1.95*SR), 0, 0.6)
        for i in range(10):    # kendang celebration roll
            add(buf, drum('kendang_tak' if i % 2 else 'ketipung', rng),
                int((1.45 + i*0.12)*SR), -0.45 + 0.1*i, 0.34)
        for i, f in enumerate((1568, 2093, 2637, 3136)):  # coin sparkle
            add(buf, metallic([(f, 0.5), (f*1.5, 0.28)], 1.1, 0.34),
                int((1.95 + i*0.13)*SR), -0.3 + 0.2*i, 0.55)
        add(buf, tone(midi(81), 1.9, 'suling'), int(1.95*SR), 0.25, 0.22)
        return master_peak(buf, -2.5)
    if name == 'rem-mundur.ogg':
        dur = 4.4; buf = np.zeros((int(dur*SR), 2))
        # low idle rumble bed
        nn = int(dur*SR); tt = np.arange(nn)/SR
        idle = (np.sin(2*np.pi*42*tt) + 0.5*np.sin(2*np.pi*84*tt)
                + 0.25*smooth(rng.standard_normal(nn), 40)) * 0.16
        add(buf, idle, 0, 0, 1.0)
        for i in range(5):     # reverse beeper
            st = 0.25 + i*0.82; n2 = int(0.42*SR); t2 = np.arange(n2)/SR
            y = (np.sin(2*np.pi*1250*t2) + 0.22*np.sin(2*np.pi*2500*t2)) \
                * env_adsr(n2, 0.012, 0.04, 0.9, 0.05)
            add(buf, y, int(st*SR), 0.35, 0.34)
        # air-brake hiss at the end
        n3 = int(0.8*SR)
        hiss = filtered_noise(n3, 1400, 9000, rng, slope=-0.4) * env_adsr(n3, 0.04, 0.2, 0.7, 0.4)
        add(buf, hiss, int(3.45*SR), -0.2, 0.22)
        return master_peak(buf, -4.0)
    if name == 'sein-klik.ogg':
        dur = 4.0; buf = np.zeros((int(dur*SR), 2))
        for i in range(6):     # indicator relay: click-clack pairs, loopable 4 s
            for j, off in enumerate((0.0, 0.34)):
                nn = int(0.035*SR); tt = np.arange(nn)/SR
                y = (rng.standard_normal(nn)*0.7
                     + 0.8*np.sin(2*np.pi*(2100 if j == 0 else 1700)*tt)) \
                    * env_decay(nn, 0.010, 0.0005)
                add(buf, y, int((0.12 + i*0.666 + off)*SR), 0.15, 0.5)
        return master_peak(buf, -4.5)
    raise ValueError(name)

SFX2 = ['horn-motor2.ogg', 'horn-car2.ogg', 'razia-sirene.ogg', 'mobil-mogok.ogg',
        'hujan-deras.ogg', 'vip-fanfare.ogg', 'rem-mundur.ogg', 'sein-klik.ogg']

def main():
    wanted = sys.argv[1:]
    def want(name): return not wanted or name in wanted
    total = 0
    for name, cfg in MUSIC2.items():
        if want(name): total += encode(a.make_music(cfg), name, 160)
    for kind in AMBIENCE2:
        name = f'ambience-{kind}.ogg'
        if want(name): total += encode(make_ambience2(kind), name, 160)
    for name, cfg in ENGINES2.items():
        if want(name): total += encode(a.make_engine(cfg, 14.0), name, 128)
    for name in SFX2:
        if want(name):
            br = 160 if name == 'hujan-deras.ogg' else 128
            total += encode(make_sfx2(name), name, br)
    for name, (syl, f0, seed, chime) in ANNOUNCE.items():
        if want(name): total += encode(pa_announcement(syl, f0, seed, chime), name, 128)
    for name, (syl, f0, seed) in NPC2.items():
        if want(name): total += encode(a.formant_voice(syl, f0, seed), name, 96)
    print(f"TOTAL generated this run: {total/1024/1024:.2f} MiB")

if __name__ == "__main__":
    main()
