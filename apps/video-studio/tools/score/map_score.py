"""按地区危险等级拼装恐怖卡点配乐（纯合成）。

usage: $PY -I tools/map_score.py        # 读 src/story.json，写 public/score.wav

音色来自 horror_lib.py（与 K 线版共用）。每个地区 16 拍：
- 第 0 拍翻页扫声 + 地区底色进场；第 1 拍分数砸下，按等级出提示音。
- 安全 / 稍需注意：八音盒旋律 + 轻鼓 + 钟表滴答。
- 需注意：拨弦琶音 + 每小节一下心跳。
- 危险 / 极度危险：每拍心跳 + 不协和弦乐簇 + 耳语。
- 濒临崩溃以上：两拍一记重击、高音弦乐簇、落点尖啸；八音盒走音。
- 每个地区最后半拍静音，让下一区的落点更突出。
片尾：重击 + 尖啸，八音盒减速走音，心电图长鸣。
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


def tier(score):
    if score >= 0:
        return 0
    if score > -10:
        return 1
    if score > -36:
        return 2
    return 3


def swish(dur=0.35, gain=0.12):
    n = int(dur * SR)
    x = H.bandnoise(n, 800, 7000)
    return x * np.sin(np.linspace(0, np.pi, n)) ** 2 * gain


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
    level = np.zeros(n)  # 0–1：当前地区的危险度，控制持续音和耳语

    # —— 开场：八音盒 + 滴答，缩图时一声扫过 ——
    ib = meta['introBeats']
    for b in range(0, ib):
        mix.add('music', H.bell(H.hz(MOTIF[b % 8] + 24), 1.6, 0.13), T(b))
        mix.add('drums', H.tick(0.1), T(b + 0.5))
    mix.add('fx', H.reverse_swell(B * 4, 0.18), T(ib - 4))
    level[:int(T(ib) * SR)] = 0.15

    for k, r in enumerate(regions):
        sb, eb = r['beat'], r['beat'] + meta['regionBeats']
        tr = tier(r['score'])
        a, b_ = int(T(sb) * SR), int(T(eb) * SR)
        level[a:b_] = min(1, max(0.1, -r['score'] / 50))
        mix.add('fx', swish(), T(sb) - 0.12)
        # 分数砸下（第 1 拍）
        hit = T(sb + 1)
        if tr == 0:
            for j, s in enumerate((26, 30, 33, 38)):
                mix.add('music', H.bell(H.hz(s + 12), 1.8, 0.16), hit + j * B / 4)
        elif tr == 1:
            mix.add('fx', H.thud(0.4), hit, 0.5)
            mix.add('music', H.bell(H.hz(37), 1.6, 0.16), hit)
            mix.add('music', H.bell(H.hz(32), 1.6, 0.14), hit + B / 2)
        elif tr == 2:
            mix.add('fx', H.dice(0.4), hit - B)
            mix.add('fx', H.thud(1.2), hit, 0.9)
            mix.add('fx', H.scrape(0.6, 0.1), hit + B / 2)
        else:
            mix.add('fx', H.dice(0.5), hit - B)
            mix.add('fx', H.reverse_swell(B, 0.25), hit - B)
            mix.duck(hit - B / 2, hit)
            mix.add('fx', H.screech(1.8, 0.17), hit)
            mix.add('fx', H.thud(2.0), hit, 1.0)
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
                mix.add('music', H.bell(H.hz(note), 0.9, 0.08), T(b))
                mix.add('music', H.bell(H.hz(note + 7), 0.9, 0.05), T(b + 0.5))
                if j % 4 == 0:
                    mix.add('drums', H.heartbeat(0.7), T(b))
            elif tr == 2:
                mix.add('drums', H.heartbeat(0.85), T(b))
                mix.add('drums', H.tick(0.07), T(b + 0.5))
                if j % 4 == 2:
                    mix.add('fx', H.scrape(0.4, 0.05), T(b + 0.5))
            else:
                if j % 2 == 0:
                    mix.add('fx', H.thud(1.4), T(b), 0.7)
                mix.add('drums', H.heartbeat(1.0), T(b + 0.5))
                if j % 4 == 3:
                    mix.add('music', H.bell(H.hz(MOTIF[j % 8] + 24) * 0.97, 1.4, 0.07), T(b))
        if tr >= 2:
            mix.add('music', H.cluster((eb - sb) * B, gain=0.03 + 0.02 * tr, top=tr == 3), T(sb))
        mix.duck(T(eb - 0.5), T(eb))

    # —— 片尾 ——
    ob = meta['outroBeat']
    level[int(T(ob) * SR):] = 1.0
    mix.add('fx', H.dice(0.5), T(ob - 1))
    mix.add('fx', H.screech(2.4, 0.16), T(ob + 2))
    mix.add('fx', H.thud(2.0), T(ob + 2))
    mix.add('music', H.cluster(B * 10, gain=0.07, top=True), T(ob))
    tt = T(ob + 4)
    for j in range(9):
        mix.add('music', H.bell(H.hz(MOTIF[j % 8] + 24) * (1 - 0.03 * j), 2.0, 0.12 * (1 - j / 11)), tt)
        tt += B * (1 + 0.2 * j)
    mix.add('fx', H.flatline(max(1.0, total - tt), 0.05), min(tt, total - 1.5))

    level = H.lowpass(level, 1.5)
    mix.bus['bed'] += drone * (0.06 + 0.1 * level) + whisper * level * 0.06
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
    print(f'写入 score.wav：{total:.1f}s，地区 {len(regions)}，等级分布 安全{tiers.count(0)}/注意{tiers.count(1)}/危险{tiers.count(2)}/崩溃{tiers.count(3)}')


if __name__ == '__main__':
    main()
