"""估计配乐的 BPM 和首拍偏移（只依赖 numpy + ffmpeg）。
usage: python -I tools/beat_grid.py track.mp3 [--min 80 --max 160]
输出：bpm、首拍秒数、节拍对齐得分，以及强拍（每 4 拍）的相位。
"""
import argparse
import subprocess

import numpy as np

SR = 22050
HOP = 256


def onset_env(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    y = np.frombuffer(raw, np.float32)
    n = 1024
    frames = np.lib.stride_tricks.sliding_window_view(y, n)[::HOP] * np.hanning(n)
    mag = np.log1p(np.abs(np.fft.rfft(frames, axis=1)))
    flux = np.maximum(0, np.diff(mag, axis=0)).sum(axis=1)
    flux = flux - np.convolve(flux, np.ones(16) / 16, mode='same')
    return np.maximum(flux, 0), len(y) / SR


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('path')
    ap.add_argument('--min', type=float, default=80)
    ap.add_argument('--max', type=float, default=160)
    a = ap.parse_args()
    env, dur = onset_env(a.path)
    fps = SR / HOP
    best = None
    for bpm in np.arange(a.min, a.max, 0.05):
        period = fps * 60 / bpm
        for ph in np.arange(0, period, 0.5):
            idx = (ph + np.arange(0, (len(env) - ph) / period) * period).astype(int)
            s = env[idx].mean()
            if best is None or s > best[0]:
                best = (s, bpm, ph)
    s, bpm, ph = best
    period = fps * 60 / bpm
    first = ph / fps
    # 强拍：4 个相位里哪一个能量最大
    idx = (ph + np.arange(0, (len(env) - ph) / period) * period).astype(int)
    bars = [env[idx[k::4]].mean() for k in range(4)]
    down = int(np.argmax(bars))
    print(f'duration {dur:.2f}s  bpm {bpm:.2f}  firstBeat {first:.3f}s  score {s / env.mean():.2f}  '
          f'downbeatOffset {down} (首个强拍 {first + down * 60 / bpm:.3f}s)')


if __name__ == '__main__':
    main()
