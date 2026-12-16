# 公共特效

在工作室选一段，展开「公共特效」，选择作用位置和模板，修改 JSON 后点「应用特效」，预览后保存。选图会把图片内嵌到当前脚本，记得把示例中的 pic1 改为实际编号。开场或结尾需在「片头与片尾」开启相应拍数。渲染、回放和内置音效均在本机运行，无需生成模型。

下面的字段合入现有脚本。片头示例适合 14 拍，最后 12 拍留给撮合与停留。

```json
{
  "introBeats": 14,
  "introAuction": {"biddingBeats": 8, "holdBeats": 4, "chartScale": "log"},
  "introFx": [{"type": "pig", "face": "seven", "beats": 2}],
  "outroBeats": 8,
  "outroFx": [{"type": "logFinale", "period": "2012 — 2026", "markers": [{"index": 1, "label": "登场"}]}]
}
```

下面的字段合入任意一个 4 拍的 segments 项。编辑框里直接填 fx 后的数组。

```json
{"fx": [
  {"type":"digits","text":"12345","step":0,"lastAt":2,"caption":"最后一位揭晓"},
  {"type":"confetti","at":2,"beats":2,"count":44,"avoidLeft":true}
]}
```

每个位置最多 12 层，按数组顺序叠放。at 是相对该位置第 0 拍的偏移，beats 默认为该位置剩余拍数。超长效果在切段时截断。可用小数，时长上限 128 拍。清空填 []。旧稿不填这三个数组时沿用原演出。

| type | 参数和行为 |
| --- | --- |
| wave | image 指向脚本图库，挥手入场 |
| spotlight | image 指向透明图，聚光描边按本层进度播放。电竞段落可另设 insertBpm 显示插段拍数，不改变底轨 |
| photos | images 为图片编号数组，labels 可传等长标签数组，every 默认每 2 拍换一张，末张停留 |
| pig | face 可选 normal、star、shock、cool、sweat、grin、tear、blank、mad、seven，caption 为短句。片头自动切换出场动作 |
| digits | text 最长 8 字，caption 为标题。step 默认 0.5 拍，lastAt 单独指定最后一字的拍点 |
| stamp、shout、barrage | text 分别为盖章、弹字、弹幕内容 |
| confetti | count 默认 44，最多 256。avoidLeft 为左侧表情留空 |
| logFinale | 仅片尾，period、lines（最多两行）、markers、footer、credit 可选。标记 index 为从 1 开始的段序，0 指开盘，dy 调整高度。编辑时随段落移动和删除 |
| mapPulse | 冲击，strength 在 0–1 之间，hit 默认第 1 拍。1 拍短段请用 hit 为 0 |
| mapTear | 冲击、故障、眼裂、余震。另可设置 pulse 震幅、seed 非负整数、echoes 递增拍点、finale 尾声模式。强度至少 0.55 才张开裂缝，尾声默认第 2 拍触发 |

图形和文字层支持 x、y（画布比例 0–1）和 scale（0.2–2），全屏效果除外。数字、文字和纸花可设 color 为 #RRGGBB。pig 或 photos 会隐藏该段旧贴纸，删掉这些层后原贴纸可继续使用。地图两类效果默认静音，sound 为 true 时叠加合成音效，全局静音仍有效。地图分档的自动冲击会让位给显式的地图层，手选的旧 effect 保留。

脚本顶层 fxAssets 是编号到 PNG、JPEG 或 WebP 的 Base64 Data URL 字典。编号仅含英文字母、数字、下划线或连字符，最长 64 字符。单图最大 6 MB，最多 64 张，图库编码后共 24 MB 以内。脚本导入仍有 28 MB 文件限制，注意为音轨留空间。整本特效包只包含特效、图库、片头坐标和包名，按相同段数顺序覆盖。不同段数请复用单层 JSON，另行添加所需图片。锁版稿应先复制。在本机验证导出的完整配置可执行以下命令。

```sh
node tools/local-render/index.mjs --input config.json --id demo --check
node tools/local-render/index.mjs --input config.json --id demo --at 1 --output frame.png
```
