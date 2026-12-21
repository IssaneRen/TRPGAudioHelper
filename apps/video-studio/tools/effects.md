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

## K 线开场和名场面

在「片头与片尾」添加 1–3 张梗图，从第一帧起依次演出，最多三秒。会使用已有片头长度，片头关闭时添加图片会开启 14 拍片头。开启梗图时替代竞价标题旁的内置贴纸。选择任意段落，在「名场面」插入图片或短片。播放器中的金色段为插段，点击「看插图」跳到本段插图淡入后的画面。

- 单篇脚本顶层 hook 是 1–3 个图片对象的数组。每个对象的 src 填 PNG、JPEG 或 WebP 的内嵌 Data URL。静图留空 frames 字段。浏览器可把 GIF 或不超过 15 秒的本机短片转换成 6 × 6 帧图并填 frames 为 36，随进度播放一遍。Live Photo 选 MOV 部分，依浏览器解码能力而定，不带原声。
- 每个 segments 项可加 live 对象。除图片字段外，beats 为额外拍数（1–32，默认选择 8），caption 为可选短句（至多 30 字），music 为可选内嵌音频，leadBeats 为提前淡入的主曲拍数（不超过本段原拍数）。例如 105 BPM 下提前 1.47 拍约为 0.84 秒。先把音频剪到所需起点。无插曲或插曲较短时，放轻之前最多四拍的声音，静音模式保持无声。
- 正文的图片贴纸可使用同样的 6 × 6 动图拼图。sticker.id 填 image，frames 填 36，素材在贴纸拍数内按顺序播放一次。静图省略 frames。
- 原图全屏分镜使用内嵌静图，省略 frames。live.motion 可选 rain、negative、storm、deck，或使用 2×2 分镜图的 farewell、dig，搭配 live.lines 的四句字幕，每句不超过 36 字。前四种分镜在淡入淡出模式下建议分别留 6、8、10、6 拍。动效按导出分辨率逐帧重绘。导入后可以编辑字幕，替换素材会恢复普通图片或短片模式。
- 抽牌分镜可在 live.motion 为 deck 时选用 bottomDeck。总拍数至少为 9 加回场停顿，建议共 12 拍。先让读者多看 1.25 拍原句，再从行情图底部升起、翻面、展开和收回，字幕在原文字区切换。
- 新增名场面默认使用 slideLeft，从左侧弹入并收向左侧。live.holdBeats 控制完整回到原收盘后停一拍或两拍，新增时默认两拍，旧稿缺省一拍。总时长至少为停顿拍数加三拍。告别、挖坟、雷电、翻牌建议分别留 10、12、14、10 拍，插曲提前 1 拍淡入。插曲尾部含有下一段弱起时可在脚本设 live.downbeat 为 true，缩短接缝淡化并保留下一根柱子的第一记重拍。省略 transition 时保持原来的淡入淡出。
- live 固定跟随本段收盘，播放完续接原曲。原段 beats 不包含插段，底轨不要预先混入插段。整片时长包含新增拍数。请导出完整脚本，旧的公共特效包只含图层，不包含这些插段或音频。素材内嵌后仍受整份配置 28 MB 限制。
