---
name: video-book-script
description: 用户显式调用 $video-book-script 时，为指定的一本书制作可导入 Issane 视频·创作的单份人生 K 线图或地图几何冲刺 JSON 脚本。
---

只处理本次明确指定的一本书。先确认书名、可读原文路径、形式、人物或地区。缺少原文就说明所缺资料。不要扫描其他图书、触发批处理、上传、锁版或自动发布。只修改交付脚本和对应核对表。

1. 若给了既有导出文件，保留原字段。计时采用拍数。给定 BPM 和目标秒数时，总拍数为目标秒数 × BPM ÷ 60，先扣片头和片尾。优先采用用户提供的配置。默认 K 线 128 BPM，地图 106 BPM。
2. 按原文顺序提取事件。记录章节名、章节文件或页码与可检索的短引句。逐条复查原文和说话人，分清事实、推断和编辑打分。缺乏依据的内容不写入。原著目录和完整原文不写入 JSON。
3. K 线用收盘值表达起伏，首段对比 opening。在地图上按区域组织事件，分数交给配置匹配图标、特效和音乐。没有地图坐标时，先使用自绘底图占位中心，在核对表列出待定位地点，不虚构边界。
4. 输出一份 UTF-8 JSON 对象和一份 Markdown 出处核对表。按用户指定目录保存，默认放工作区忽略目录 .local/video-drafts/ 或 Git 仓库外的用户目录。不要写入网站静态目录。导入路径为「视频·创作 → 对应形式 → 视频脚本 → 导入导出 → 导入脚本」。

脚本示意如下，实际内容用本次原文替换。脚本名最多 160 字，段落 1 至 500 个。format 为 kline 或 map。geo 为 1921、1925、custom 中的字符串。片头和片尾可选，拍数为 0 时跳过。段落 beats 为 0.125 至 128，effect 为 none、flash、shake 或 tear。地图的 none 跟随档位。x 与 y 以左上角为原点，各在 0 至 1000，polygon 可选，最多 2048 个坐标对。自绘区域用 shapes 空数组。不要提供 lock 字段。

```json
{
  "format":"kline","id":"draft","name":"书名 · 人物","opening":100,"geo":"custom",
  "introBeats":0,"introText":"","outroBeats":0,"outroText":"",
  "segments":[
    {"title":"事件","text":"画面正文","source":"卷章、行号及短引句","value":100,"beats":4,"effect":"none","x":500,"y":500,"shapes":[]}
  ]
}
```

交付前在 TRPGAudioHelper 根目录运行下面的校验，第二个参数可改成配置实际 BPM。单支视频不超过 600 秒。汇报段数、时长、未决项和文件路径。

```bash
node apps/video-studio/tools/check-script.mjs /path/to/script.json 128
```
