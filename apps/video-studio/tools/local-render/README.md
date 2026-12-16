# 工作室本机导出

在 `apps/video-studio` 执行。Node.js 22 以上，机器需有中文字体。仅命令行工具使用这组依赖，无须把它们装到服务器或网页包。整片导出还需本机 FFmpeg 支持 libx264、AAC。所有输入均来自本地文件和脚本内嵌数据，工具不拉取站点账号或远程音轨。

```sh
npm ci --prefix tools/local-render
node --test tools/local-render.test.mjs
node tools/local-render/index.mjs --input story.json --aspect classic --check
node tools/local-render/index.mjs --input story.json --aspect classic --at 3.4 --output preview.png
node tools/local-render/index.mjs --input story.json --aspect classic --output movie.mp4
```

- 可输入工作室导出的单份 K 线脚本，或完整配置加 `--id`。若需还原自定义页眉、页脚、地图分档或外层 BPM，请使用完整配置。单份 K 线默认页眉「人生 K 线图」、页脚「涨跌为剧情演绎」。没有节拍来源时会报错。
- 默认沿用脚本 `aspect`，未标注的旧脚本沿用 1:1，已核验的三条 Remotion 竖屏锁版按成片摘要恢复 1080 × 1630。新建脚本使用 `classic`。可临时指定 `classic`、`3:4`、`9:16`、`1:1`、`16:9`、`4:3`，不改源文件。地图沿用方形。锁版配置请在网页复制后再改画幅或音轨。
- `--size` 指短边 540、720、1080（默认），`--fps` 支持 24、30（默认）、60。抽帧按 `--at` 指定秒数取该时刻所在帧，输出 PNG，无需音频环境。整片使用 H.264 和 48 kHz 双声道 AAC，MP4 在本机生成。
- 内嵌音乐、合成音乐和静音直接读取脚本。内置曲目和地图按档配乐需要 `--presets /本机目录`，按音乐 ID 查找同名 MP3。单曲可以用 `--audio /本机原曲.mp3` 显式提供源文件，沿用脚本原始 BPM、变速和剪去拍数设置。不要传成片混音或其他录音代替原曲。配乐使用网页相同的 Web Audio 编排。缺曲、解码错误和不支持的组合都会终止。
- `--check` 只做环境、脚本和素材预检，整片预检包含实际配乐解码和混音。输出必须明确指定到已有目录，默认拒绝覆盖；确需替换请加 `--replace`。成功时打印尺寸、总帧数、秒数及选中帧号。
- 网页与本机共用绘图、配乐和时序逻辑。不同机器字体、图形引擎和音视频编码器会影响最终像素、样本或压缩文件摘要。未写入工作室脚本的项目专用覆盖层不会自动载入。
