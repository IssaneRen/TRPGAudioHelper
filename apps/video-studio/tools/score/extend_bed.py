"""按小节把原曲接长，再导出涨/跌/闷三种版本，供 score.py 使用。
usage: python -I tools/extend_bed.py public/bgm.mp3 --seconds 200 --bpm 105 --first-beat 0.563 --loop-from 16 --loop-to 56
接法：先完整播到第 loop-to 小节，再反复接第 loop-from..loop-to 小节，接缝做 30ms 交叉淡化。
"""
import argparse
import subprocess
from pathlib import Path

import numpy as np

SR = 44100


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--seconds', type=float, required=True)
    ap.add_argument('--bpm', type=float, default=105)
    ap.add_argument('--first-beat', type=float, default=0.563)
    ap.add_argument('--loop-from', type=int, default=16)
    ap.add_argument('--loop-to', type=int, default=56)
    a = ap.parse_args()
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', a.src, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    y = np.frombuffer(raw, np.float32).reshape(-1, 2)
    bar = 4 * 60 / a.bpm
    at = lambda k: int((a.first_beat + k * bar) * SR)
    head = y[:at(a.loop_to)]
    loop = y[at(a.loop_from):at(a.loop_to)]
    xf = int(0.03 * SR)
    ramp = np.linspace(0, 1, xf)[:, None]
    out = head.copy()
    need = int(a.seconds * SR) + SR
    while len(out) < need:
        seg = loop.copy()
        seg[:xf] = seg[:xf] * ramp + out[-xf:] * (1 - ramp)
        out = np.concatenate([out[:-xf], seg])
    tail = y[at(a.loop_to):]
    out = np.concatenate([out[:need], tail[:0]])
    stems = Path(a.src).parent / 'stems'
    stems.mkdir(exist_ok=True)
    bed = stems / 'bed.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', str(bed)],
                   input=out.astype(np.float32).tobytes(), check=True)
    variants = {
        'bed_up.wav': 'highpass=f=70,equalizer=f=5000:t=h:w=3000:g=4',
        'bed_down.wav': 'rubberband=pitch=0.5:formant=preserved,lowpass=f=650,bass=g=5,volume=1.7',
        'bed_muffled.wav': 'lowpass=f=260,volume=1.3',
    }
    for name, af in variants.items():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(bed), '-af', af, str(stems / name)], check=True)
    print(f'底轨 {len(out) / SR:.1f}s，接缝每 {len(loop) / SR:.2f}s 一次，已导出 {", ".join(variants)}')


if __name__ == '__main__':
    main()
