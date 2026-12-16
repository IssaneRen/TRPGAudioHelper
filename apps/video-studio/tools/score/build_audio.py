"""用新英格兰的合成配乐器生成台本预览音频。依赖 NumPy 和含 libmp3lame 的 ffmpeg。

从台本工作目录运行 python3 -I "$VIDEO_STUDIO_HOME/tools/score/build_audio.py"

每段的第一个采样对齐第 0 拍，首拍前的留白由播放器负责。地区落分在第 1 拍。
"""
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = globals().get('PROJECT_ROOT', Path.cwd())
sys.path.insert(0, str(Path(__file__).resolve().parent))
import map_score as score  # noqa: E402

SR = score.SR
BPM = 106
INTRO, REGION, OUTRO = 12, 16, 16
# 档位由新英格兰的配乐器按代表分值决定。这里的数值只控制音色，不会写入台本。
LEVELS = {'A': 3, 'B': -6, 'C': -24, 'D': -54}
DEST = ROOT / 'assets' / 'audio'


def sample(beat):
    return round(beat * 60 * SR / BPM)


def synthesize(tmp):
    # 各段间隔六拍，超过混响尾音长度，避免前一区的声音串到下一区。
    parts = [('intro', 0, INTRO)]
    regions = []
    beat = INTRO + 6
    for key, value in LEVELS.items():
        if 'ABCD'[score.tier(value)] != key:
            raise ValueError(f'请核对 {key} 的配乐分档')
        parts.append((key, beat, REGION))
        regions.append({'score': value, 'beat': beat})
        beat += REGION + 6
    parts.append(('outro', beat, OUTRO))
    meta = dict(bpm=BPM, firstBeat=0, introBeats=INTRO, regionBeats=REGION,
                outroBeat=beat, durationSec=(beat + OUTRO) * 60 / BPM)
    (tmp / 'src').mkdir()
    (tmp / 'public').mkdir()
    (tmp / 'src/story.json').write_text(json.dumps(dict(meta=meta, regions=regions)))
    # 配乐器只在临时目录读写，保留原工程的 story.json 与 score.wav。
    original = score.ROOT
    try:
        score.ROOT = tmp
        score.main()
    finally:
        score.ROOT = original
    with wave.open(str(tmp / 'public/score.wav')) as wav:
        if (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (SR, 2, 2):
            raise ValueError('配乐器输出格式已更改')
        for name, start, length in parts:
            wav.setpos(sample(start))
            raw = wav.readframes(sample(length))
            yield name, np.frombuffer(raw, '<i2').reshape(-1, 2) / 32768.


def encode(name, pcm):
    # 头尾过零防爆音。入场只淡入 4 毫秒以保留敲击瞬态。
    pcm *= score.H.ramp(len(pcm), .004, .09)[:, None]
    src = ['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR),
           '-ac', '2', '-i', 'pipe:0']
    # 减少深低音，给小扬声器留出余量。按整段响度调增益，限制极短尖峰并补偿限幅器的延迟。
    filters = 'highpass=f=32,bass=g=-3:f=85'
    audio = pcm.astype('<f4').tobytes()
    report = subprocess.run(src + ['-af', filters + ',loudnorm=print_format=json', '-f', 'null', '-'],
                            input=audio, stderr=subprocess.PIPE, check=True).stderr.decode()
    loudness = json.loads(report[report.rindex('{'):report.rindex('}') + 1])
    target = {'intro': -20, 'A': -19, 'B': -19, 'C': -18, 'D': -17, 'outro': -18}[name]
    gain = target - float(loudness['input_i'])
    limiter = 'alimiter=limit=0.78:level=0:attack=4:release=65:latency=1'
    out = DEST / f'{name}.mp3'
    subprocess.run(src + ['-v', 'error', '-af', f'{filters},volume={gain:.3f}dB,{limiter}',
                          '-c:a', 'libmp3lame', '-b:a', '160k', '-write_xing', '1', '-y', str(out)],
                   input=audio, check=True)
    print(f'{out.name:10} {len(pcm)/SR:.5f}s  目标 {target} LUFS')


if __name__ == '__main__':
    DEST.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as directory:
        for track, samples in synthesize(Path(directory)):
            encode(track, samples)
