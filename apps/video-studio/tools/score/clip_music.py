"""将本地曲目片段裁为 20 秒试听，首尾去爆音，保留原曲速度和动态。"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

ROOT = globals().get('PROJECT_ROOT', Path.cwd())
RATE = 44100


def clip(source, dest, start=0, title='', artist=''):
    first = round(start * RATE)
    args = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-i', str(source), '-vn',
            '-af', f'aresample={RATE},atrim=start_sample={first}:end_sample={first + 20 * RATE}',
            '-ac', '2', '-ar', str(RATE)]
    pcm = subprocess.check_output(args + ['-f', 'f32le', '-'])
    if len(pcm) != 20 * RATE * 8:
        raise ValueError(f'{source} 从第 {start} 秒起不足 20 秒')
    raw = ['ffmpeg', '-nostdin', '-nostats', '-hide_banner', '-f', 'f32le',
           '-ar', str(RATE), '-ac', '2', '-i', 'pipe:0']
    probe = subprocess.run(raw + ['-af', 'loudnorm=print_format=json', '-f', 'null', '-'],
                           input=pcm, stderr=subprocess.PIPE, check=True).stderr.decode()
    levels = json.loads(probe[probe.rindex('{'):probe.rindex('}') + 1])
    loudness = float(levels['input_i'])
    if loudness < -55:
        raise ValueError(f'{source} 的音量过低，请检查音源')
    gain = min(-17 - loudness, -1 - float(levels['input_tp']))
    filters = f'volume={gain:.3f}dB,afade=t=in:d=0.006,afade=t=out:st=19.75:d=0.25'
    dest.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        out = Path(tmp) / dest.name
        subprocess.run(raw + ['-loglevel', 'error', '-af', filters, '-metadata', 'title=' + title,
                              '-metadata', 'artist=' + artist, '-c:a', 'libmp3lame',
                              '-b:a', '160k', '-write_xing', '1', str(out)], input=pcm, check=True)
        out.replace(dest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('number', help='截图编号，例如 11')
    parser.add_argument('source', type=Path, help='本地音源路径')
    opts = parser.parse_args()
    catalog = json.loads((ROOT / 'data/icon-music.json').read_text())
    track = catalog['tracks'][opts.number]
    clip(opts.source, ROOT / track['src'], track['start'], track['name'], track['artist'])
