"""按事件拼装恐怖卡点配乐（纯合成，只依赖 numpy + ffmpeg）。

usage: python3 -I horror_lib.py      # 读 src/story.json，写 public/score.wav

价格就是 SAN 值。每个事件按 SAN 的升降选乐段：
- 底层一直有：D 与降 A（三全音）的低频持续音 + 风声，SAN 越低，耳语噪声越大。
- 回 SAN（涨）：走调八音盒弹 D 小调动机 + 轻心跳，落点一声钟。
- 掉 SAN（跌）：每拍心跳 + 不协和弦乐簇渐强 + 金属刮擦；掉得越多，落点低频越重。
- 停牌：只剩持续音和钟表滴答。
- 爆点：前一小节先摇骰子，心跳从八分加密到十六分、弦乐簇推高，落点前静半拍，落点尖啸 + 重击。
- 结尾：八音盒减速走音，心跳停，剩一声心电图长鸣。
最后整体过一遍立体声长混响，所有落点都在节拍网格上。
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = globals().get('PROJECT_ROOT', Path.cwd())
SR = 44100
rng = np.random.default_rng(1921)
D1 = 36.708


def hz(semi, base=D1):
    return base * 2 ** (semi / 12)


def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))


def ramp(n, a, r):
    """a 秒淡入、r 秒淡出的包络"""
    i = np.arange(n)
    return np.minimum(1, i / max(1, a * SR)) * np.minimum(1, (n - i) / max(1, r * SR))


def saw(f, n, harmonics=16, detune=(0.0,)):
    t = np.arange(n) / SR
    out = np.zeros(n)
    for d in detune:
        ff = f * (1 + d)
        k = np.arange(1, harmonics + 1)
        k = k[k * ff < 9000]
        out += (np.sin(2 * np.pi * np.outer(k, t) * ff + rng.uniform(0, 6.28)) / k[:, None]).sum(0)
    return out / len(detune)


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / np.sqrt(1 + (f / cutoff) ** 4), len(x)) if a else x


def bandnoise(n, lo, hi):
    X = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    y = np.fft.irfft(X, n)
    return y / (np.abs(y).max() + 1e-9)


# —— 音色 ——
def heartbeat(gain=1.0):
    """lub-dub：两下低频闷击，第二下更轻"""
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for at, g, f0 in ((0.0, 1.0, 62), (0.17, 0.62, 54)):
        i = int(at * SR)
        m = n - i
        tt = t[:m]
        f = 34 + (f0 - 34) * np.exp(-tt * 18)
        out[i:] += np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(m, 0.09) * g
    return np.tanh(out * 1.8) * 0.75 * gain


def thud(heavy=1.0):
    """掉 SAN 落点的低频重击，heavy 越大越沉越长"""
    n = int((0.6 + 0.6 * heavy) * SR)
    t = np.arange(n) / SR
    f = 28 + 90 * np.exp(-t * 9)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 0.25 + 0.25 * heavy)
    click = bandnoise(n, 1500, 6000) * env_exp(n, 0.012) * 0.5
    return np.tanh((body + click) * (1.5 + heavy)) * 0.8


def bell(f, dur=1.6, gain=0.16):
    """八音盒 / 钟：非谐泛音 + 轻微走音"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    wob = 1 + 0.004 * np.sin(2 * np.pi * 5.3 * t)
    out = np.zeros(n)
    for ratio, g, tau in ((1, 1, dur / 3), (2.76, 0.45, dur / 6), (5.40, 0.22, dur / 10), (8.93, 0.1, dur / 16)):
        out += np.sin(2 * np.pi * f * ratio * np.cumsum(wob) / SR) * env_exp(n, tau) * g
    return out * np.minimum(1, np.arange(n) / 30) * gain


def cluster(dur, gain=0.06, top=False):
    """不协和弦乐簇：小二度堆叠 + 颤音，慢起"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    semis = [36, 37, 38, 42] if top else [24, 25, 30, 31]
    out = sum(saw(hz(s), n, harmonics=10, detune=(-0.006, 0.005)) for s in semis)
    trem = 1 + 0.25 * np.sin(2 * np.pi * 6.5 * t)
    swell = (np.arange(n) / n) ** 1.5
    return out * trem * swell * ramp(n, 0.01, 0.05) * gain


def screech(dur=1.4, gain=0.12):
    """落点尖啸：高音弦乐簇下滑 + 摩擦噪声"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for s in (60, 61, 63, 66):
        f = hz(s) * (1 - 0.18 * (t / dur) ** 1.3)
        out += np.sin(2 * np.pi * np.cumsum(f) / SR + 0.3 * np.sin(2 * np.pi * 7 * t))
    out += bandnoise(n, 2500, 9000) * 0.8
    return np.tanh(out * 0.9) * env_exp(n, dur / 2.5) * np.minimum(1, np.arange(n) / 60) * gain


def scrape(dur=0.5, gain=0.07):
    """金属刮擦：噪声过梳状共振"""
    n = int(dur * SR)
    x = rng.standard_normal(n) * env_exp(n, dur / 3)
    d = int(SR / rng.uniform(300, 700))
    y = x.copy()
    for i in range(d, n):
        y[i] += 0.93 * y[i - d]
    return y / (np.abs(y).max() + 1e-9) * gain


def dice(gain=0.35):
    """骰子在桌上滚：一串衰减的短促敲击"""
    n = int(0.6 * SR)
    out = np.zeros(n)
    t, gap = 0.0, 0.05
    while t < 0.5:
        i = int(t * SR)
        m = int(0.012 * SR)
        click = bandnoise(m, 1800, 7000) * env_exp(m, 0.003)
        out[i:i + m] += click[:n - i] * (1 - t * 1.4)
        t += gap * rng.uniform(0.7, 1.3)
        gap *= 1.18
    return out * gain


def tick(gain=0.12):
    n = int(0.03 * SR)
    return bandnoise(n, 2000, 8000) * env_exp(n, 0.004) * gain


def reverse_swell(dur, gain=0.2):
    n = int(dur * SR)
    x = bandnoise(n, 200, 6000) * 0.6 + cluster(dur, gain=1, top=True) * 0.4
    return x * (np.arange(n) / n) ** 2.5 * gain


def flatline(dur, gain=0.08):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 1000 * t) * ramp(n, 0.005, 0.6) * gain


class Mix:
    def __init__(self, seconds):
        self.n = int(seconds * SR) + 2 * SR
        self.bus = {k: np.zeros(self.n) for k in ('bed', 'drums', 'music', 'fx')}

    def add(self, bus, x, at, gain=1.0):
        i = int(at * SR)
        if i >= self.n or i < 0:
            return
        j = min(self.n, i + len(x))
        self.bus[bus][i:j] += x[:j - i] * gain

    def duck(self, t0, t1):
        a, b = int(t0 * SR), int(t1 * SR)
        for k in ('bed', 'drums', 'music'):
            self.bus[k][a:b] *= np.linspace(1, 0.05, b - a) ** 2


def reverb(x, seconds=2.6, seed=0):
    """指数衰减噪声脉冲做的长混响（FFT 卷积）"""
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    ir = r.standard_normal(n) * np.exp(-np.arange(n) / (seconds / 6.9 * SR))
    ir = lowpass(ir, 5000)
    ir[0] = 0
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[:len(x)]
    return y / (np.abs(ir).sum() ** 0.5 * 30)


# 八音盒动机（D 小调，半音下滑结尾，听着就不对劲）
MOTIF = [26, 29, 33, 32, 29, 26, 25, 26]


def main():
    story = json.loads((ROOT / 'src' / 'story.json').read_text())
    meta, intro, events = story['meta'], story['intro'], story['events']
    B = 60 / meta['bpm']
    T = lambda beat: meta['firstBeat'] + beat * B
    total = meta['durationSec']
    mix = Mix(total)
    top = max(99.0, max(e['close'] for e in events))

    # 底层持续音：D1 + 降A1（三全音），慢速拍频；风声
    n = mix.n
    t = np.arange(n) / SR
    drone = (np.sin(2 * np.pi * hz(0) * t) + 0.7 * np.sin(2 * np.pi * hz(6) * 1.003 * t)
             + 0.3 * np.sin(2 * np.pi * hz(12) * 0.997 * t)) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.11 * t))
    wind = lowpass(rng.standard_normal(n), 500) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * t + 1))
    wind /= np.abs(wind).max()
    whisper = bandnoise(n, 900, 3200) * np.clip(np.sin(2 * np.pi * 3.1 * t) * np.sin(2 * np.pi * 0.37 * t), 0, 1)
    # 耳语随 SAN 变：每个事件之后按当前 SAN 设电平
    level = np.zeros(n)
    prev = intro.get('issuePrice', events[0]['close'])
    segs = []
    for i, e in enumerate(events):
        end = events[i + 1]['beat'] if i + 1 < len(events) else story['outroBeat']
        mode = 'hold' if e.get('suspended') else ('up' if e['close'] > prev else 'down' if e['close'] < prev else 'flat')
        segs.append((e['beat'], end, mode, e, prev))
        a, b = int(T(e['beat']) * SR), int(T(end) * SR)
        level[a:b] = 1 - e['close'] / top
        prev = e['close']
    level[int(T(story['outroBeat']) * SR):] = 1.0
    level = lowpass(level, 2)
    mix.bus['bed'] += drone * 0.11 + wind * 0.05 + whisper * level * 0.05

    # —— 开场：八音盒独奏 → 摇骰建卡 → 落点重击进入终端 ——
    mix.add('fx', thud(1.2), T(0), 0.8)
    for k, b in enumerate(range(intro['auctionBeat'], intro['openStampBeat'])):
        mix.add('music', bell(hz(MOTIF[k % len(MOTIF)] + 24), 1.8, 0.14), T(b))
        mix.add('drums', tick(), T(b + 0.5))
    mix.add('fx', dice(0.5), T(intro['openStampBeat'] - 1))
    mix.add('fx', thud(1.0), T(intro['openStampBeat']))
    mix.add('music', bell(hz(14 + 24), 2.5, 0.2), T(intro['openStampBeat']))
    for b in range(intro['openStampBeat'] + 1, intro['terminalBeat']):
        mix.add('drums', heartbeat(0.7), T(b))
    mix.add('fx', reverse_swell(B * 2, 0.25), T(intro['terminalBeat'] - 2))

    # —— 主体 ——
    up_i = 0
    for sb, eb, mode, e, prevc in segs:
        banner = e.get('banner')
        delta = e['close'] - prevc
        heavy = min(2.0, abs(delta) / 6)
        if mode == 'up':
            mix.add('music', bell(hz(38 + (up_i % 3) * 3), 2.2, 0.2), T(sb))
            for k, b in enumerate(range(sb, eb)):
                for s in range(2):
                    note = MOTIF[(up_i * 4 + k * 2 + s) % len(MOTIF)] + 24
                    mix.add('music', bell(hz(note), 1.2, 0.11), T(b + s / 2))
                if (b - sb) % 2 == 0:
                    mix.add('drums', heartbeat(0.5), T(b))
            up_i += 1
        elif mode in ('down', 'flat'):
            if not banner:
                mix.add('fx', thud(heavy), T(sb), 0.6 + 0.3 * heavy)
                mix.add('fx', scrape(0.4, 0.05 + 0.03 * heavy), T(sb + 0.5))
            mix.add('music', cluster((eb - sb) * B, gain=0.03 + 0.02 * heavy), T(sb))
            for b in range(sb, eb):
                mix.add('drums', heartbeat(0.9), T(b))
                mix.add('drums', tick(0.08), T(b + 0.5))
        else:  # hold
            for b in range(sb, eb):
                mix.add('drums', tick(0.16), T(b))
                mix.add('drums', tick(0.08), T(b + 0.5))

        if banner:
            pre = 4
            st = T(sb - pre)
            mix.add('fx', dice(0.55), st)  # 先来一句“过个 SAN check”
            if banner['tone'] == 'red':  # 好事：大成功之类
                mix.add('fx', reverse_swell(pre * B, 0.18), st)
                for s in range(pre * 2):
                    mix.add('music', bell(hz(MOTIF[s % 8] + 36), 0.8, 0.08), T(sb - pre + s / 2))
                mix.duck(T(sb - 0.5), T(sb))
                for k, s in enumerate((26, 33, 38, 45)):
                    mix.add('music', bell(hz(s + 12), 3.0, 0.18), T(sb) + k * 0.03)
                mix.add('fx', thud(0.6), T(sb), 0.7)
            else:
                mix.add('music', cluster(pre * B, gain=0.07, top=True), st)
                mix.add('fx', reverse_swell(pre * B, 0.3), st)
                for s in range(pre * 4):  # 心跳越来越快
                    if s < 8 and s % 2:
                        continue
                    mix.add('drums', heartbeat(0.4 + 0.6 * s / (pre * 4)), T(sb - pre + s / 4))
                mix.duck(T(sb - 0.5), T(sb))
                mix.add('fx', screech(1.6, 0.16), T(sb))
                mix.add('fx', thud(2.0), T(sb), 1.0)
                mix.add('fx', scrape(0.9, 0.12), T(sb + 0.25))

    # —— 结尾：八音盒减速走音，心跳停，长鸣 ——
    ob = story['outroBeat']
    mix.add('fx', screech(2.0, 0.12), T(ob))
    mix.add('fx', thud(2.0), T(ob))
    tt = T(ob) + 0.8
    for k in range(10):
        mix.add('music', bell(hz(MOTIF[k % 8] + 24) * (1 - 0.03 * k), 2.0, 0.12 * (1 - k / 12)), tt)
        tt += B * (1 + 0.18 * k)
    mix.add('fx', flatline(max(1.0, total - tt + 0.2), 0.06), min(tt, total - 1.5))

    dry = mix.bus['bed'] + mix.bus['drums'] * 0.9 + mix.bus['music'] + mix.bus['fx']
    wet_src = mix.bus['music'] + mix.bus['fx'] * 0.6 + mix.bus['drums'] * 0.25
    left = dry + reverb(wet_src, seed=1) * 0.9
    right = dry + reverb(wet_src, seed=2) * 0.9
    end = int(total * SR)
    st = np.stack([left[:end], right[:end]], 1)
    st[-SR:] *= np.linspace(1, 0, SR)[:, None]
    st = np.tanh(st * 1.2)
    st = st / np.abs(st).max() * 0.92
    dst = ROOT / 'public' / 'score.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', str(dst)],
                   input=(st * 32767).astype('<i2').tobytes(), check=True)
    modes = [m for _, _, m, _, _ in segs]
    print(f"写入 {dst.name}：{total:.1f}s，回SAN {modes.count('up')} / 掉SAN {modes.count('down')} / 持平 {modes.count('flat')} / 停牌 {modes.count('hold')}，"
          f"爆点 {sum(1 for s in segs if s[3].get('banner'))}")


if __name__ == '__main__':
    sys.exit(main())
