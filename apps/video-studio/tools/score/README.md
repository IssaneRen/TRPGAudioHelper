# 本地节拍与配乐工具

在素材工程目录运行，安装 Python 3、NumPy 和 FFmpeg。变速需要 FFmpeg 提供 rubberband。所有音轨与脚本输入留在本机。执行前保存同名旧输出。

- `python3 -I "$VIDEO_STUDIO_HOME/tools/score/beat_grid.py" track.mp3` 测首拍和 BPM。
- `extend_bed.py` 按指定小节扩展原曲并导出不同情绪的底轨，参数见 `--help`。
- `score.py` 读取当前目录的 `src/story.json` 与 `public/stems/`，生成 `public/score.wav`。使用 `--no-bed` 只合成节奏层。具体曲目需按来源署名。

`VIDEO_STUDIO_HOME` 指向本仓 `apps/video-studio`。制作工程可以用相对链接转发命令。画幅切换和已有配乐的导出均无需重新制作底轨。

## 地图和 SAN 音轨

- `horror_lib.py` 是共用音色库，也可单独运行合成 SAN 时间线。
- `map_score.py` 读取四档地图，`map_score_five.py` 用于旧版五档地图和同步撕裂提示。两者都从执行目录读取 `src/story.json`，输出 `public/score.wav`。
- `build_audio.py` 使用四档配乐生成 106 BPM 台本试听段，写入 `assets/audio/`。`clip_music.py` 按本机 `data/icon-music.json` 截取已取得授权的试听音频。服务端不运行这些命令。
