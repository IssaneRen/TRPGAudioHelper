"""按事件拼装 DJ 卡点配乐（只依赖 numpy + ffmpeg）。

usage: python -I tools/score.py            # 读 src/story.json，写 public/score.wav
       python -I tools/score.py --no-bed   # 不混原曲，只要合成的 DJ 层

每个事件按涨跌选乐段，规则都在 SEGMENTS / banner_* 里：
- 涨：原曲亮版 + 四拍底鼓 + 反拍镲 + 反拍贝斯 + 上行琶音（D 小调 i–VI–III–VII）
- 跌：原曲降八度闷版 + 半拍鼓 + 808 下滑低音 + 下行音
- 停牌：只剩闷住的原曲 + 钟摆滴答
- 爆点：前一小节铺垫（涨=军鼓滚奏+上升扫频，跌=反向镲+下沉扫频），落点前空半拍，落点重击 + 低频轰鸣 + 镲
原曲的三个版本由 ffmpeg 预先导出到 public/stems/（见 README）。
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = globals().get('PROJECT_ROOT', Path.cwd())
SR = 44100
rng = np.random.default_rng(7)

# D 小调：上扬走 i–VI–III–VII，下沉在 i 和 bII 之间来回
NOTE = {'D': 0, 'Eb': 1, 'F': 3, 'G': 5, 'A': 7, 'Bb': 8, 'C': 10}
D2 = 73.416
UP_PROG = [('D', [0, 3, 7]), ('Bb', [8, 12, 15]), ('F', [3, 7, 10]), ('C', [10, 14, 17])]
DOWN_PROG = [('D', [0, 3, 7]), ('Eb', [1, 5, 8])]


def hz(semi, base=D2):
    return base * 2 ** (semi / 12)


def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))


def saw(f, n, harmonics=24, detune=(0.0,)):
    t = np.arange(n) / SR
    out = np.zeros(n)
    for d in detune:
        ff = f * (1 + d)
        k = np.arange(1, harmonics + 1)
        k = k[k * ff < 9000]
        out += (np.sin(2 * np.pi * np.outer(k, t) * ff + rng.uniform(0, 6.28)) / k[:, None]).sum(0)
    return out / len(detune)


def kick(heavy=False):
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    f = 45 + (150 if heavy else 110) * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * env_exp(n, 0.22 if heavy else 0.14)
    click = rng.standard_normal(n) * env_exp(n, 0.003) * 0.3
    return np.tanh((body + click) * (1.8 if heavy else 1.4))


def hat(open_=True):
    n = int((0.16 if open_ else 0.05) * SR)
    x = np.diff(rng.standard_normal(n + 1))  # 一阶差分当高通
    return x * env_exp(n, 0.05 if open_ else 0.012) * 0.16


def clap():
    n = int(0.25 * SR)
    x = np.diff(rng.standard_normal(n + 1)) * 0.5 + rng.standard_normal(n) * 0.3
    e = env_exp(n, 0.07)
    for off in (0.0, 0.011, 0.022):  # 三下快速重叠，像拍手
        i = int(off * SR)
        e[i:i + 200] += 0.6
    return x * e * 0.32


def snare(v=1.0):
    n = int(0.14 * SR)
    t = np.arange(n) / SR
    return (rng.standard_normal(n) * 0.6 + np.sin(2 * np.pi * 190 * t)) * env_exp(n, 0.045) * 0.28 * v


def tick():
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 1800 * t) * env_exp(n, 0.008) * 0.25


def pluck(f, dur=0.14, bright=14, gain=0.18):
    n = int(dur * SR)
    return saw(f, n, harmonics=bright) * env_exp(n, dur / 3.5) * gain


def stab(semis, dur, gain=0.14, octave=2):
    n = int(dur * SR)
    out = sum(saw(hz(s + 12 * octave), n, harmonics=18, detune=(-0.008, 0, 0.008)) for s in semis)
    a = np.minimum(1, np.arange(n) / (0.004 * SR))
    return out * a * env_exp(n, dur / 2.2) * gain


def pad(semis, dur, bright=6, gain=0.07, octave=1):
    n = int(dur * SR)
    out = sum(saw(hz(s + 12 * octave), n, harmonics=bright, detune=(-0.004, 0.004)) for s in semis)
    a = np.minimum(1, np.arange(n) / (0.08 * SR)) * np.minimum(1, (n - np.arange(n)) / (0.08 * SR))
    return out * a * gain


def bass(f, dur, gain=0.32):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)
    return np.tanh(x * 1.6) * env_exp(n, dur / 2) * np.minimum(1, np.arange(n) / 80) * gain


def sub808(f0, f1, dur, gain=0.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 3.2)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * 2.2) * env_exp(n, dur / 1.6) * gain


def sweep(dur, up=True, gain=0.22):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = (200 + 3800 * (t / dur) ** 2) if up else (900 * np.exp(-t * 3) + 40)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR)
    noise = np.diff(rng.standard_normal(n + 1)) if up else rng.standard_normal(n) * 0.3
    amp = (t / dur) ** 1.6 if up else np.exp(-t * 1.2)
    return (tone * 0.4 + noise * 0.5) * amp * gain


def crash(dur=1.6, reverse=False, gain=0.2):
    n = int(dur * SR)
    x = np.diff(rng.standard_normal(n + 1)) * 0.7 + rng.standard_normal(n) * 0.2
    e = env_exp(n, dur / 4)
    return (x * (e[::-1] if reverse else e)) * gain


def impact(tone):
    n = int(2.2 * SR)
    t = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(32 + 60 * np.exp(-t * 6)) / SR) * env_exp(n, 0.7) * 0.7
    out = boom.copy()
    k = kick(heavy=True)
    out[:len(k)] += k * 0.9
    c = crash(2.0, gain=0.22 if tone != 'green' else 0.12)
    out[:len(c)] += c
    return np.tanh(out * 1.3)


class Mix:
    def __init__(self, seconds):
        self.n = int(seconds * SR) + SR
        self.bus = {k: np.zeros(self.n) for k in ('drums', 'music', 'fx')}
        self.kicks = []

    def add(self, bus, x, at, gain=1.0):
        i = int(at * SR)
        if i >= self.n:
            return
        j = min(self.n, i + len(x))
        self.bus[bus][i:j] += x[:j - i] * gain

    def sidechain(self):
        g = np.ones(self.n)
        dur = int(0.22 * SR)
        shape = 1 - 0.65 * np.exp(-np.arange(dur) / (0.07 * SR))
        for t in self.kicks:
            i = int(t * SR)
            j = min(self.n, i + dur)
            g[i:j] = np.minimum(g[i:j], shape[:j - i])
        return g


def load_wav(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--no-bed', action='store_true')
    ap.add_argument('--bed-gain', type=float, default=0.55)
    a = ap.parse_args()

    story = json.loads((ROOT / 'src' / 'story.json').read_text())
    meta = story['meta']
    bpm, first = meta['bpm'], meta['firstBeat']
    B = 60 / bpm
    T = lambda beat: first + beat * B
    total = meta['durationSec']
    mix = Mix(total)
    events = story['events']
    intro = story['intro']

    # 每个事件的乐段模式
    segs = []  # (startBeat, endBeat, mode)
    prev = 100.0
    for i, e in enumerate(events):
        end = events[i + 1]['beat'] if i + 1 < len(events) else story['outroBeat']
        if e.get('suspended'):
            mode = 'hold'
        else:
            mode = 'up' if e['close'] >= prev else 'down'
        segs.append((e['beat'], end, mode, e, prev))
        prev = e['close']

    # —— 开场：标题重击 → 竞价滴答渐紧 → 开盘章重击 → 律动进场 ——
    mix.add('fx', impact('white'), T(0) - 0.02, 0.7)
    for b in range(intro['auctionBeat'], intro['openStampBeat']):
        mix.add('drums', tick(), T(b))
        mix.add('drums', tick(), T(b + 0.5), 0.6)
    mix.add('fx', sweep(T(intro['openStampBeat']) - T(intro['openStampBeat'] - 4), up=True), T(intro['openStampBeat'] - 4))
    mix.add('fx', impact('red'), T(intro['openStampBeat']))
    mix.kicks.append(T(intro['openStampBeat']))
    for b in range(intro['openStampBeat'] + 1, intro['terminalBeat']):
        mix.add('drums', kick(), T(b), 0.8)
        mix.kicks.append(T(b))
    mix.add('fx', sweep(B * 2, up=True), T(intro['terminalBeat'] - 2), 0.8)

    # —— 主体：逐事件拼乐段 ——
    up_i = down_i = 0
    for k, (sb, eb, mode, e, prevc) in enumerate(segs):
        banner = e.get('banner')
        # 每个事件的落点都加一记重音：涨=亮镲+重鼓，跌=低频闷击
        if not banner:
            if mode == 'up':
                mix.add('fx', crash(0.6, gain=0.2), T(sb))
                mix.add('drums', kick(heavy=True), T(sb), 1.0)
            elif mode == 'down':
                mix.add('fx', sub808(hz(-5), hz(-12), B * 1.2, gain=0.55), T(sb))
                mix.add('fx', crash(0.35, gain=0.12), T(sb))
        if mode == 'up':
            root, chord = UP_PROG[up_i % len(UP_PROG)]
            up_i += 1
            mix.add('music', stab(chord, B * 0.9), T(sb))
            # 价格跳动的上行两音
            mix.add('fx', pluck(hz(chord[-1] + 24)), T(sb), 1.4)
            mix.add('fx', pluck(hz(chord[-1] + 29)), T(sb + 0.25), 1.1)
            for b in range(sb, eb):
                mix.add('drums', kick(), T(b))
                mix.kicks.append(T(b))
                mix.add('drums', hat(), T(b + 0.5))
                mix.add('drums', hat(False), T(b + 0.25), 0.6)
                mix.add('drums', hat(False), T(b + 0.75), 0.6)
                if (b - 1) % 2 == 1:
                    mix.add('drums', clap(), T(b))
                mix.add('music', bass(hz(NOTE[root] + (12 if NOTE[root] < 6 else 0)), B * 0.45), T(b + 0.5))
                # 16 分音符上行琶音
                for s in range(4):
                    semi = chord[(s + (b - sb) * 4) % 3] + 24 + 12 * ((s + (b - sb) * 4) // 3 % 2)
                    mix.add('music', pluck(hz(semi), dur=0.12, bright=10, gain=0.09), T(b + s / 4))
        elif mode == 'down':
            root, chord = DOWN_PROG[down_i % len(DOWN_PROG)]
            down_i += 1
            span = (eb - sb) * B
            mix.add('music', pad(chord, span, bright=5, gain=0.08, octave=0), T(sb))
            mix.add('music', sub808(hz(NOTE[root]), hz(NOTE[root] - 7), min(span, B * 3)), T(sb))
            mix.add('fx', pluck(hz(chord[-1] + 17), bright=8), T(sb), 0.9)
            mix.add('fx', pluck(hz(chord[0] + 12), bright=8), T(sb + 0.25), 0.9)
            for b in range(sb, eb):
                if (b - sb) % 2 == 0:  # 半拍感：两拍一下重鼓
                    mix.add('drums', kick(heavy=True), T(b))
                    mix.kicks.append(T(b))
                else:
                    mix.add('drums', snare(0.8), T(b))
                mix.add('drums', hat(False), T(b + 0.5), 0.35)
        else:  # hold 停牌
            mix.add('music', pad([0, 3, 7], (eb - sb) * B, bright=3, gain=0.06, octave=0), T(sb))
            for b in range(sb, eb):
                mix.add('drums', tick(), T(b), 1.2)

        # 爆点：前一小节铺垫，落点前空半拍
        if banner:
            pre = 4
            up_tone = banner['tone'] != 'green'
            st = T(sb - pre)
            if up_tone:
                mix.add('fx', sweep(pre * B, up=True), st)
                for s in range(pre * 4):
                    v = 0.35 + 0.65 * s / (pre * 4)
                    step = 1 if s < pre * 2 else 0.5  # 后半段加密成 16 分
                    mix.add('drums', snare(v), T(sb - pre + s / 4), 1.0 if step == 0.5 or s % 2 == 0 else 0)
            else:
                mix.add('fx', crash(pre * B, reverse=True, gain=0.25), st)
                mix.add('fx', sweep(pre * B, up=False, gain=0.3), st)
            gap_a, gap_b = int(T(sb - 0.5) * SR), int(T(sb) * SR)
            for bus in ('drums', 'music'):
                mix.bus[bus][gap_a:gap_b] *= np.linspace(1, 0, gap_b - gap_a) ** 2
            mix.add('fx', impact(banner['tone']), T(sb))
            mix.kicks.append(T(sb))

    # —— 结尾：律动停，只留和弦长音 ——
    ob = story['outroBeat']
    mix.add('fx', impact('white'), T(ob), 0.8)
    mix.add('music', pad([0, 3, 7], total - T(ob), bright=6, gain=0.09), T(ob))

    sc = mix.sidechain()
    out = mix.bus['drums'] * 0.9 + mix.bus['music'] * sc + mix.bus['fx']

    if not a.no_bed:
        stems = {m: load_wav(ROOT / 'public' / 'stems' / f'bed_{m}.wav') for m in ('up', 'down', 'muffled')}
        bed = np.zeros(mix.n)
        fade = int(0.02 * SR)
        cut = lambda t: int(t * SR)
        spans = [(0, T(intro['terminalBeat']), 'muffled')] + \
                [(T(sb), T(eb), {'up': 'up', 'down': 'down', 'hold': 'muffled'}[m]) for sb, eb, m, _, _ in segs] + \
                [(T(ob), total, 'muffled')]
        for t0, t1, m in spans:
            i, j = cut(t0), min(cut(t1) + fade, mix.n, len(stems[m]))
            if j <= i:
                continue
            w = np.ones(j - i)
            w[:fade] = np.linspace(0, 1, min(fade, j - i))
            w[-fade:] = np.minimum(w[-fade:], np.linspace(1, 0, fade))
            bed[i:j] += stems[m][i:j] * w
        out += bed * a.bed_gain * sc

    # 结尾淡出 + 软限幅
    n_end = int(total * SR)
    out = out[:n_end]
    out[-SR:] *= np.linspace(1, 0, SR)
    out = np.tanh(out * 1.1)
    out = out / np.abs(out).max() * 0.92
    pcm = (out * 32767).astype('<i2').tobytes()
    dst = ROOT / 'public' / 'score.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-ac', '2', str(dst)], input=pcm, check=True)
    modes = [m for _, _, m, _, _ in segs]
    print(f"写入 {dst.name}：{total:.1f}s，涨 {modes.count('up')} 段 / 跌 {modes.count('down')} 段 / 停牌 {modes.count('hold')} 段，"
          f"爆点 {sum(1 for s in segs if s[3].get('banner'))} 个，底鼓 {len(mix.kicks)} 下")


if __name__ == '__main__':
    main()
