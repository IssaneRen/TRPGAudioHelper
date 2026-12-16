"""按地区危险等级拼装恐怖卡点配乐（纯合成）。

usage: $PY -I map_score_five.py        # 读 src/story.json，写 public/score.wav

五档（与画面撕裂同步）：
- 0 安全（≥0）：八音盒 + 轻鼓 + 滴答。
- 1 注意（>-20）：拨弦琶音，每小节一下心跳，八音盒开始走音。
- 2 危险（>-40）：每拍心跳 + 低音弦乐簇 + 耳语，落点重击 + 刮擦。
- 3 崩溃边缘（>-58）：两拍一记重击、高音弦乐簇、教团吟唱铺底；落点前静半拍，尖啸 + 次低频下坠；
  第 4/7/10/13 拍跟画面余震一起出故障噪声。
- 4 禁区（涂黑）：每拍工业重击、吟唱 + 无限下坠的谢泼德音、最后一小节心跳加到十六分；
  落点撕裂声 + 尖啸 + 次低频；拉莱耶再加一声低音号角。
片尾：撕裂 + 重击，八音盒减速走音，心电图长鸣。
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import horror_lib as H  # noqa: E402

ROOT = globals().get('PROJECT_ROOT', Path.cwd())
SR = H.SR
MOTIF = H.MOTIF
rng = np.random.default_rng(1925)


def tier(score):
    if score >= 0:
        return 0
    if score > -20:
        return 1
    if score > -40:
        return 2
    if score > -58:
        return 3
    return 4


def swish(dur=0.35, gain=0.12):
    n = int(dur * SR)
    return H.bandnoise(n, 800, 7000) * np.sin(np.linspace(0, np.pi, n)) ** 2 * gain


def bandpass_fft(x, peaks):
    """多峰共振（元音共振峰）：peaks = [(中心频率, 带宽, 增益)]"""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = sum(a * np.exp(-((f - c) / bw) ** 2) for c, bw, a in peaks)
    return np.fft.irfft(X * g, len(x))


def chant(dur, gain=0.05, root=26):
    """教团吟唱：D 与降 A 的男声合唱（锯齿波过“啊”的共振峰），慢颤音"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k, s in enumerate((root, root + 6, root + 12, root + 13)):
        vib = 1 + 0.006 * np.sin(2 * np.pi * (4.6 + 0.3 * k) * t + k)
        f = H.hz(s) * vib
        ph = 2 * np.pi * np.cumsum(f) / SR
        v = sum(np.sin(ph * h) / h for h in range(1, 30) if H.hz(s) * h < 6000)
        out += v
    out = bandpass_fft(out, [(700, 130, 1.0), (1150, 160, 0.6), (2600, 300, 0.25)])
    swell = np.minimum(1, t / 1.5) * np.minimum(1, (dur - t) / 0.8)
    breath = 0.8 + 0.2 * np.sin(2 * np.pi * 0.25 * t)
    return out / (np.abs(out).max() + 1e-9) * swell * breath * gain


def shepard(dur, gain=0.05, speed=0.12):
    """无限下坠的谢泼德音：八度叠加的下滑音，按对数频率套高斯包络"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k in range(8):
        pos = (k / 8 - speed * t) % 1.0            # 0–1 的循环位置，随时间下降
        f = 40 * 2 ** (pos * 8)
        amp = np.exp(-((pos - 0.5) / 0.2) ** 2)
        out += np.sin(2 * np.pi * np.cumsum(f) / SR) * amp
    return out / 4 * H.ramp(n, 0.8, 0.8) * gain


def subdrop(dur=1.6, gain=0.7):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 22 + 70 * np.exp(-t * 2.2)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * 2.2) * H.env_exp(n, dur / 2) * gain


def rip(dur=0.9, gain=0.5):
    """撕裂：一串粗糙的噪声颗粒，带通从高往低扫，尾巴是低频撕扯"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    at = 0.0
    while at < dur * 0.8:
        i = int(at * SR)
        m = int(SR * rng.uniform(0.004, 0.02))
        g = rng.standard_normal(m) * H.env_exp(m, 0.004) * rng.uniform(0.4, 1.0)
        out[i:i + m] += g[:n - i]
        at += rng.uniform(0.002, 0.012) * (1 + 3 * at / dur)
    X = np.fft.rfft(out)
    f = np.fft.rfftfreq(n, 1 / SR)
    X *= np.exp(-((np.log(f + 1) - np.log(2500)) / 1.2) ** 2) + 0.3
    out = np.fft.irfft(X, n)
    low = np.sin(2 * np.pi * np.cumsum(60 + 30 * np.sin(2 * np.pi * 13 * t)) / SR) * H.env_exp(n, dur / 3) * 0.6
    y = out / (np.abs(out).max() + 1e-9) + low
    return np.tanh(y * 1.6) * np.minimum(1, np.arange(n) / 40) * H.env_exp(n, dur / 1.8) * gain


def glitch(dur=0.18, gain=0.25):
    """故障噪声：降采样 + 量化的噪声和方波碎片"""
    n = int(dur * SR)
    x = rng.standard_normal(n) * 0.5 + np.sign(np.sin(2 * np.pi * rng.uniform(80, 300) * np.arange(n) / SR))
    hold = int(rng.uniform(8, 30))
    x = np.repeat(x[::hold], hold)[:n]
    x = np.round(x * 3) / 3
    gate = (np.floor(np.arange(n) / (SR * 0.02)) % 2 == 0) * 1.0
    return x * gate * H.ramp(n, 0.002, 0.03) * gain


def horn(dur=3.0, gain=0.35):
    """低音号角：降 A 和 D 的低八度锯齿，慢起慢落，带滑音"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for s, g in ((8, 1.0), (14, 0.6), (2, 0.8)):
        f = H.hz(s) * (1 - 0.04 * (t / dur)) * (1 + 0.004 * np.sin(2 * np.pi * 3 * t))
        ph = 2 * np.pi * np.cumsum(f) / SR
        out += g * sum(np.sin(ph * h) / h for h in range(1, 40))
    out = H.lowpass(out, 900)
    return np.tanh(out * 0.8) * np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 1.0) * gain


def industrial(gain=1.0):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * np.cumsum(40 + 120 * np.exp(-t * 30)) / SR) * H.env_exp(n, 0.12)
    metal = H.bandnoise(n, 300, 4000) * H.env_exp(n, 0.05) * 0.6
    return np.tanh((body + metal) * 3) * 0.6 * gain


def main():
    story = json.loads((ROOT / 'src' / 'story.json').read_text())
    meta, regions = story['meta'], story['regions']
    B = 60 / meta['bpm']
    T = lambda b: meta['firstBeat'] + b * B
    total = meta['durationSec']
    mix = H.Mix(total)
    n = mix.n
    t = np.arange(n) / SR
    drone = (np.sin(2 * np.pi * H.hz(0) * t) + 0.7 * np.sin(2 * np.pi * H.hz(6) * 1.003 * t)) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.11 * t))
    whisper = H.bandnoise(n, 900, 3200) * np.clip(np.sin(2 * np.pi * 3.1 * t) * np.sin(2 * np.pi * 0.37 * t), 0, 1)
    level = np.zeros(n)

    ib = meta['introBeats']
    for b in range(ib):
        mix.add('music', H.bell(H.hz(MOTIF[b % 8] + 24), 1.6, 0.13), T(b))
        mix.add('drums', H.tick(0.1), T(b + 0.5))
    mix.add('fx', H.reverse_swell(B * 4, 0.18), T(ib - 4))
    level[:int(T(ib) * SR)] = 0.1

    for k, r in enumerate(regions):
        sb, eb = r['beat'], r['beat'] + meta['regionBeats']
        tr = tier(r['score'])
        a, b_ = int(T(sb) * SR), int(T(eb) * SR)
        level[a:b_] = min(1, max(0.05, -r['score'] / 70))
        # 飞行：切区前两拍一声长扫
        mix.add('fx', swish(B * 2, 0.08 + 0.03 * tr), T(sb - 2))
        hit = T(sb + 1)
        if tr == 0:
            for j, s in enumerate((26, 30, 33, 38)):
                mix.add('music', H.bell(H.hz(s + 12), 1.8, 0.16), hit + j * B / 4)
        elif tr == 1:
            mix.add('fx', H.thud(0.4), hit, 0.5)
            mix.add('music', H.bell(H.hz(37), 1.6, 0.16), hit)
            mix.add('music', H.bell(H.hz(32) * 0.98, 1.6, 0.14), hit + B / 2)
        elif tr == 2:
            mix.add('fx', H.dice(0.4), hit - B)
            mix.add('fx', H.thud(1.2), hit, 0.9)
            mix.add('fx', H.scrape(0.6, 0.12), hit + B / 2)
        else:
            mix.add('fx', H.dice(0.5), hit - B)
            mix.add('fx', H.reverse_swell(B * (2 if tr == 4 else 1), 0.3), hit - B * (2 if tr == 4 else 1))
            mix.duck(hit - B / 2, hit)
            mix.add('fx', H.screech(2.2, 0.15 + 0.04 * (tr - 3)), hit)
            mix.add('fx', H.thud(2.0), hit, 1.0)
            mix.add('fx', subdrop(1.8, 0.55 + 0.2 * (tr - 3)), hit)
            mix.add('fx', glitch(0.3, 0.2), hit)
            if r['tear'] >= 0.55:
                mix.add('fx', rip(1.2 if r['id'] != 'rlyeh' else 2.2, 0.55), hit)
            for bb in (4, 7, 10, 13):
                mix.add('fx', glitch(0.16, 0.12 + 0.1 * r['tear']), T(sb + bb))
            if r['id'] == 'rlyeh':
                mix.add('music', horn(B * 6, 0.4), T(sb + 3))
                mix.add('fx', subdrop(3.0, 0.8), T(sb + 3))
        # 铺底
        for j, b in enumerate(range(sb, eb - 1)):
            if tr == 0:
                for s in range(2):
                    mix.add('music', H.bell(H.hz(MOTIF[(j * 2 + s) % 8] + 24), 1.1, 0.1), T(b + s / 2))
                if j % 2 == 0:
                    mix.add('drums', H.heartbeat(0.35), T(b))
                mix.add('drums', H.tick(0.07), T(b + 0.5))
            elif tr == 1:
                note = [26, 33, 37, 32][j % 4] + 12
                mix.add('music', H.bell(H.hz(note) * (1 - 0.004 * j), 0.9, 0.08), T(b))
                mix.add('music', H.bell(H.hz(note + 7), 0.9, 0.05), T(b + 0.5))
                if j % 4 == 0:
                    mix.add('drums', H.heartbeat(0.7), T(b))
            elif tr == 2:
                mix.add('drums', H.heartbeat(0.85), T(b))
                mix.add('drums', H.tick(0.07), T(b + 0.5))
                if j % 4 == 2:
                    mix.add('fx', H.scrape(0.4, 0.06), T(b + 0.5))
            elif tr == 3:
                if j % 2 == 0:
                    mix.add('fx', H.thud(1.4), T(b), 0.7)
                mix.add('drums', H.heartbeat(1.0), T(b + 0.5))
                if j % 4 == 3:
                    mix.add('music', H.bell(H.hz(MOTIF[j % 8] + 24) * 0.95, 1.4, 0.07), T(b))
            else:
                mix.add('drums', industrial(0.8 + 0.2 * r['tear']), T(b))
                beats = 4 if j >= 11 else 2 if j >= 6 else 1
                for s in range(beats):
                    mix.add('drums', H.heartbeat(0.9), T(b + 0.5 + s / beats / 2))
                if j % 4 == 1:
                    mix.add('fx', H.scrape(0.5, 0.08), T(b + 0.25))
                if j % 3 == 2:
                    mix.add('music', H.bell(H.hz(MOTIF[j % 8] + 23) * 0.93, 1.6, 0.06), T(b))
        dur = (eb - sb) * B
        if tr >= 2:
            mix.add('music', H.cluster(dur, gain=0.03 + 0.015 * tr, top=tr >= 3), T(sb))
        if tr >= 3:
            mix.add('music', chant(dur - B, gain=0.04 + 0.03 * (tr - 3) + 0.03 * r['tear']), T(sb + 1))
        if tr == 4:
            mix.add('music', shepard(dur - B, gain=0.04 + 0.04 * r['tear']), T(sb + 1))
        mix.duck(T(eb - 0.5), T(eb))

    ob = meta['outroBeat']
    level[int(T(ob) * SR):] = 1.0
    mix.add('fx', H.dice(0.5), T(ob - 1))
    mix.add('fx', rip(1.6, 0.55), T(ob + 2))
    mix.add('fx', H.screech(2.4, 0.16), T(ob + 2))
    mix.add('fx', H.thud(2.0), T(ob + 2))
    mix.add('fx', subdrop(2.5, 0.7), T(ob + 2))
    mix.add('music', H.cluster(B * 10, gain=0.07, top=True), T(ob))
    mix.add('music', chant(B * 12, gain=0.06), T(ob + 2))
    tt = T(ob + 4)
    for j in range(9):
        mix.add('music', H.bell(H.hz(MOTIF[j % 8] + 24) * (1 - 0.03 * j), 2.0, 0.12 * (1 - j / 11)), tt)
        tt += B * (1 + 0.2 * j)
    mix.add('fx', H.flatline(max(1.0, total - tt), 0.05), min(tt, total - 1.5))

    level = H.lowpass(level, 1.5)
    mix.bus['bed'] += drone * (0.05 + 0.13 * level) + whisper * level ** 1.5 * 0.09
    dry = mix.bus['bed'] + mix.bus['drums'] * 0.9 + mix.bus['music'] + mix.bus['fx']
    wet = mix.bus['music'] + mix.bus['fx'] * 0.6 + mix.bus['drums'] * 0.25
    end = int(total * SR)
    st = np.stack([(dry + H.reverb(wet, seed=1) * 0.9)[:end], (dry + H.reverb(wet, seed=2) * 0.9)[:end]], 1)
    st[-SR:] *= np.linspace(1, 0, SR)[:, None]
    st = np.tanh(st * 1.2)
    st = st / np.abs(st).max() * 0.92
    dst = ROOT / 'public' / 'score.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', str(dst)],
                   input=(st * 32767).astype('<i2').tobytes(), check=True)
    tiers = [tier(r['score']) for r in regions]
    print(f'写入 score.wav：{total:.1f}s，地区 {len(regions)}，档位 ' + ' '.join(f'{k}:{tiers.count(k)}' for k in range(5)))


if __name__ == '__main__':
    main()
