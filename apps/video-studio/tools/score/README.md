# 本地节拍与配乐工具

在素材工程目录运行，安装 Python 3、NumPy 和 FFmpeg。变速需要 FFmpeg 提供 rubberband。所有音轨与脚本输入留在本机。执行前保存同名旧输出。

- `python3 -I "$VIDEO_STUDIO_HOME/tools/score/beat_grid.py" track.mp3` 测首拍和 BPM。
- `extend_bed.py` 按指定小节扩展原曲并导出不同情绪的底轨，参数见 `--help`。
- `score.py` 读取当前目录的 `src/story.json` 与 `public/stems/`，生成 `public/score.wav`。使用 `--no-bed` 只合成节奏层。具体曲目需按来源署名。

`VIDEO_STUDIO_HOME` 指向本仓 `apps/video-studio`。制作工程可以用相对链接转发命令。画幅切换和已有配乐的导出均无需重新制作底轨。
