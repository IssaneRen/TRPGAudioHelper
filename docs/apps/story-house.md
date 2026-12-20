# 剧情·文游的剧本、评分与模型配置

## 渡轮试点与交互

《末班渡轮早走了七分钟》的新局启用四幕调查。玩家从剧本架进入，直接点选行动即可建档。键盘 1～3 选择行动，4 聚焦自由输入，空格或点击正文展开当前文字。右上角可查案卷、回看全文、切换音效和打开设置。设置里可以换作者、重写当前回合、换局或主动封存。已有普通回合的老存档保留原判分方式，点「新开一局」进入四幕版本。

界面参考 [Midnight Gamble](https://byakko-the-kat.github.io/midnight-gamble/?v=2) 公开页面的暗色分层、衬线标题、随场景变化的反馈和独立画册。保留本应用的原生 ES 模块、流式接口与账号存档。图片用 `decode()` 解码后淡入，文字按动画帧更新。开启系统减少动态效果时直接显示文字。音效默认关闭。开启后，Web Audio 在少数场合合成船笛、钟声、翻页、证物和收尾的短音效，切到后台停止。页面没有语音朗读或持续铺底的音轨。渡轮的[十二张场景画](story-house-ferry-cg.md)按本局到访解锁。其他故事的[主场景](story-house-covers.md)在剧本架使用缩略图，进入故事再加载可放大的原画。

### 过关与阻塞

| 条件 | 渡轮的判定 |
| --- | --- |
| 调查顺序 | 四幕按必需证物推进。两次推理各有三项选择，错误选项扣时间和相应维度，要重新判断。 |
| 最终数值 | 船岸信任 ≥ 60，误判风险 ≤ 15，核查时间 ≥ 10，物证强度 ≥ 20，时序还原 ≥ 16，善后落实 ≥ 8。界面根据网关返回的 `stage.thresholds` 绘制短刻线。 |
| 提交 | 集齐 14 项必需证据且满足全部门槛后才会出现提交行动。最早第 15 回合，最晚第 20 回合。终幕可用两项各限一次的补救行动。 |
| 未达成 | 核查时间跌破 10 或第 20 回合仍未提交会失败。主动收尾和撤案都封存当局。重复查已得证据只付代价。 |

剧情服的 `src/story/campaign.ts` 用本局证物、服务端判分和当前行动计算下一步。菜单行动和已配置的同义表达直接结算。自由输入只有本幕候选可匹配时才交作者判断。一次只认一个动作，重写沿用已判意图。开放补写的场景允许模型补一句经检查的现场反应，推理题和错误选项沿用定稿，不能写入数值、证物、场景、选项或结局。已确定的剧本文字先展示，模型补写与备用尝试共用 10 秒预算。作者离线仍可执行固定动作，需要模型辨明的输入若调用失败会保留原进度。

其他剧本使用下文的普通规则，所有剧本共用越界指令检查、上下文边界与 [Pi 执行层](story-pi.md)。普通剧仍由模型演绎和提议评分。扩展分幕机制需为对应剧本编写独立的场景、证据、分值和门槛，另做通关和失败回放。

### 首次启用与回滚

1. 主仓在 `apps/story-house` 运行 `npm run build`。网关用 `pnpm install --frozen-lockfile`、`pnpm test` 和 `pnpm build`，生产包需要包含构建时打包的 Pi。文游测试使用替身作者。存在私有渡轮文件时会额外回放实际剧本。
2. 获得发布授权后，将独立网关日常目录的 `data/story/ferry-clock.campaign.json` 单独放入服务器当前版本的同一目录，与私有 `catalog.json` 同步校验。发布改稿前比对线上旧版哈希，仅更新目标文件，两份配置均保持网关用户可读写（0600），由 Git 忽略。发布脚本继承整个 `data/story/`。新网关启动时读取配置，前端随后发布。没有该文件时新局使用原规则，既有分幕局可回看，续写会提示缺少对应版本。
3. 从剧本架开新局，核对六项状态和开场画册，验证首个证物、刷新恢复和模型调用记录。回滚时让网关、脚本版本和已有存档相容，保留私有文件和账号库快照，详见[迁移清单](../ops/storage-and-migration.md)。仅停用 Pi 时使用 `STORY_PI=0`。

本轮 15 本测试剧的新局在第一次行动时写入 `edition: 3`。没有版本号的老局读取 `original`，第二版局读取 `editions["2"]`。已选过行动的玩家从右上角「设置」点「新开一局」读新稿。空存档首次行动使用新版。私有目录只放在网关。

网关构建并加载生产环境后，可执行 `node scripts/eval-story-campaign.mjs` 使用当前路由进行计费实测。它用内存数据库走自由输入、错答、阻塞与补证路径，输出模型调用成功数、实际采用的短句数、每回合预览和结算耗时。程序通过后还需检查 `classified` 与 `shown`，并实读对话。

## 先写出陌生人也能玩的两页

1. **第一句给人一个落脚点。** 读者合上书架介绍，只看这一句，能说清自己在干什么、眼前来了谁。比如「你刚接夜班，一个穿红雨衣的女人就来找你退末班船的票。」
2. **把感情落在一件小事上。** 两个人以往怎么分一只咸鸭蛋，能让玩家明白今天为什么难以独吞一百块。把解释他们情分的形容词删掉，听听这件事还能不能打动人。
3. **让三个选项真的有区别。** 遵守约定、先去核实、当面谈条件各有代价。把选项里的每个人、每样东西圈出来，检查它们是否已在眼前。谜底可以往后留，行动理由得在这一页。
4. **点下去就有回音。** 玩家问谁，就让谁先答。答不了，说清他亲眼见过什么。玩家做事，先写事情办成了几分。留一个值得插手的变化，把下一次决定交还玩家。
5. **换人盲读。** 隐去大纲与设定，让第一次看的人复述「我是谁、谁在等我、我有什么可失去、我刚才那句有用吗」。复述错了就回到最早缺信息的那句话。换一位读者再走另一个选择。最后用真实模型查一个没选过的事实有没有从对白或选项里漏出来。

## 手动修改剧本和评分

**改一本剧本**。在独立仓库 `trpg-ai-gateway` 的私有 `data/story/catalog.json` 搜索书名或 `id`。数组从上到下就是剧本架顺序。调整标题或移动位置时沿用原 `id`，存档和剧本路由都按这个标识关联。[剧本加载逻辑](https://github.com/IssaneRen/trpg-ai-gateway/blob/main/src/story/stories.ts)

| 想改什么 | 编辑位置 | 何时生效 |
| --- | --- | --- |
| 书架文案、主角和开场 | 私有目录条目的 `title`、`genre`、`premise`、`role`、`opening`、`choices`。开场行动写三个，第四项自由输入由页面提供 | 网关发布后开新局 |
| 人物此刻想要什么、在场时知道什么 | 同一本的 `cast`。玩家在开场就知道的隐情可放在 `privateOpening.text`，在 `privateOpening.knownBy` 填开场知情人。玩家会看见这段话 | 普通自由续写时结合本局历史 |
| 真相、每轮叙事要求、该剧怎样才值得给分 | 同一本的 `direction`。写清可查的物证、何种行动能验证推断、终章要交代什么 | 普通自由续写或写终章时传给模型 |
| 可以提前收尾的情形 | 同一本的 `redLine`。填写已发生、可明确核对的事件，玩家能在规则中看到这句话；秘密真相放在 `direction` | 下一次普通回合判定 |
| 每本的评分维度、初始值与具体判分尺度 | 编辑 `data/story/catalog.json` 对应剧本的 `dimensions` 数组 | 网关发布后下一次生成生效 |

**亲自写普通剧本的前三条分支**。可选的 `openingResponses` 是三个对象组成的数组。每个 `action` 对上一个首选原文，`text` 写实际给玩家读的回应，`choices` 写接下来的三个行动。`effects` 按本剧维度逐项填变化值和 `reason`，有搜索判定的剧本另填 `goalFound` 为 0 或 1。`progress`、`consequences`、`closure` 分别是推进、后果和兑现程度，每项整数 0 到 3。网关按原有规则计分。分幕剧直接改对应的 `.campaign.json`，正文和数值由行动及条件决定。

**第二轮交给模型**。在每个首选回应内可加 `guidance`，用下一步选项原文作键。各自写清能看到的事实、谁来回答和写到哪里就停。命中时只有这一条说明会代替 `cast` 与 `direction`，不要在其中提前列出后面的秘密。自由输入与已有剧情照常衔接。重写首轮会把已选分支的正文交给作者作为依据。

**保留旧稿**。改稿前把上版的 `premise`、`role`、`opening`、`choices`、`cast`、`direction` 以及有用到的 `privateOpening`、`openingResponses`、`campaign` 归入 `editions` 的对应旧版号，再递增顶层 `edition`。分幕稿归档时把上版独立文件的内容放进旧版的 `campaign`。书名、目标和评分维度共用，勿把改版当作修改这些规则的存档迁移。

**检查**。在有私有目录的独立网关内运行 `pnpm build` 和 `node scripts/eval-story-openings.mjs`。离线逐条验证开场、预写回应、后续菜单与存档。加载模型配置后运行 `node scripts/eval-story-openings.mjs --live porter campus` 进行计费抽查，每本沿第一个按钮走到模型接手，使用内存存档。还需读一遍输出，检查人名、物件、钱数和先后。分幕剧用上方的渡轮验收命令。

**编辑专属结局**。在对应剧本的 `goal.minimums` 填写维度 key 和达标下限，所有项目须同时达标。有搜索目标时再写 `goal.discovery.label`（玩家看到的任务）和 `rule`（模型如何根据本轮已经发生的事认定找到）。找到后跟随该局存档。带有 `goal` 的剧本从第 15 回合按专属目标收束，第 20 回合按实际进度结算。

**编辑维度**。在私有目录找到剧本，编辑 `dimensions` 数组。可设置 1～8 项，数组顺序就是展示顺序。下面是普通剧本的两项评分示例。

```json
[
  {"key":"bond","label":"船岸信任","initial":45,"meaning":"当事人是否愿意陪你复现经过。","scale":"尊重约定且完成复核加2；未经核实就当众指责减2；普通寒暄给0。"},
  {"key":"proof","label":"独立证据","initial":10,"meaning":"结论有多少独立来源互相印证。","scale":"仅复述证词给0；找到独立时标并验证加2；把未经核实的猜测写入报告减2。"}
]
```

保留 `key` 可以改名并沿用旧局分数。新增维度从 `initial` 起算，移除维度后，原来的回合仍展示当时的名称和得分。改初始值影响新局和还没有这项分数的存档。重写当轮从该轮开始时的分数重算。同一剧本的 `ratingRules.stepLimit` 设置每项单回合上限（1～4），`softAt` 设置高低分缓冲起点（65～90），由服务器统一执行。

**编辑共用写作 skill**。修改网关的 `skills/story-fiction/SKILL.md` 正文并发布。普通模式的续写、自由输入、重写与终章都在服务端加载这套规则。分幕模式的短反应使用 `src/story/campaign.ts` 的独立指令。单本的人物写在 `cast`，真相和例外写在 `direction`。具体回放方法见[人物对白调研与验证](../reports/story-dialogue-2026-12-03.md)。中文调优主要参考两份 MIT 项目的固定版本：Oh Story 的 `story-deslop` 用于核对因果、安排详略和去套话，Chinese Novelist 的对白指南用于区分说话人的目的、口吻和潜台词。网关每次生成只加载本地改写的短指引。[Oh Story 去 AI 味](https://github.com/zenstory-ai/oh-story-claudecode/blob/7f2eb1c11d61bc23c2ded5d2ee6ebf00dccb2cdf/skills/story-deslop/SKILL.md) · [Chinese Novelist 对白指南](https://github.com/PenglongHuang/chinese-novelist-skill/blob/3357582d95de9614aace7e16bc732e0ce822bb6a/references/guides/dialogue-writing.md)

**改全站提示词或完结目标**。在 `src/story/game.ts` 搜索“你是中文互动小说作者”改共用要求，搜索“普通回合必须返回”改普通回合评分说明，搜索“现在写终章”改结局要求。保留程序读取的 JSON 字段，`text` 排第一以支持流式阅读。成熟度分成目标推进、行动后果、线索回收，每项每轮加 0～3 分，总上限分别是 40、30、30。要改硬性目标，改 `addPoints`、`chapter` 和 `limit`：当前从第 15 回合起，成熟度合计达到 80 就收尾，第 20 回合兜底。最早判定回合由 `earliestEndingRound` 控制，网页从网关读取回合区间。旧局已满 20 回合且仍在进行时，下次行动写完结局，保留全部历史回合。[回合与结局源码](https://github.com/IssaneRen/trpg-ai-gateway/blob/main/src/story/game.ts)

**发布源码改动**。私有目录的剧本调整需独立同步并重启，Git 不会携带这些文件。在网关仓库运行 `pnpm test` 和 `pnpm build`。测试通过后按网关发布流程上线，现有流程在普通提交推送至 `main` 时自动运行。若同时改了玩家页面，再单独构建发布父仓库的文游页面。上线后用登录账号开一局，核对剧本顺序、开场选项与一轮实际判分。[网关发布流程](https://github.com/IssaneRen/trpg-ai-gateway/blob/main/.github/workflows/deploy.yml) · [网页应用维护](README.md)

## 后续用跑团人物写支线

现有 AI 对话先按服务端登录身份和 NPC 的 `supportedPlayerIds` 检查可见性。`buildNpcPrompt` 读取角色卡的身份、口吻、私有 AI 设定、关联 Wiki，以及公共记忆和该角色与当前玩家的单独记忆。Wiki 按玩家过滤加密文字与段落。对话按 NPC 和玩家保存历史和近期上下文。[人设拼装](https://github.com/IssaneRen/trpg-ai-gateway/blob/main/src/prompt/prompt-builder.ts) · [Wiki 可见性](https://github.com/IssaneRen/trpg-ai-gateway/blob/main/src/memory/wiki-memory.ts)

文游目前使用剧本和本局回合。后续可在剧本中手动指定出场角色 ID、可采用的设定、固定场景、推进条件和结局。服务端先检查角色可见性，再按当前场景取身份、口吻和获准使用的事实。用本局的行动发放线索，并以 `runId` 保存已到场景、已获线索和人物态度。私聊历史、团后私有记忆和本局状态分别保存。自由输入也要经当前场景允许的行动判定，模型负责演绎人物与后果。这部分是接入方案，尚未启用。

## 查询 Cursor 模型

以下命令适用于 Bash 或 zsh。粘贴 Cursor Dashboard 生成的 API key 后按回车，终端会列出模型 ID 和名称。模型清单能验证密钥，实际续写还需要该账号有相应模型权限和额度。

```bash
bash -c 'read -rsp "Cursor API key: " key; echo >&2; curl --fail-with-body -sS -u "$key:" https://api.cursor.com/v1/models' |
  python3 -c 'import json,sys; print("\n".join(m["id"]+"  "+m["displayName"] for m in json.load(sys.stdin)["items"]))'
```

密钥来自 [Cursor Dashboard](https://cursor.com/dashboard/api)。查询用的是 [Cloud Agents 的模型清单](https://docs.grok.com/build/agents-window/cloud-agent/api/endpoints)。网关用 [Cursor 官方 SDK](https://docs.grok.com/build/agents-window/sdk/typescript) 的纯文本模式生成回合，每次调用使用独立临时目录，关闭内置工具及 MCP。

## 在现网启用

通过 SSH 登录 `ubuntu@issane.cn`，用 `nano /home/ubuntu/trpg-ai-gateway.env` 编辑现有文件。只添加或更新需要的行，每个变量保留一份。保留原有 DeepSeek 密钥及站内其他服务配置。

```dotenv
CURSOR_API_KEY=替换为你的Cursor密钥
STORY_CURSOR_MODELS=替换为查到的模型ID
STORY_DEEPSEEK_BACKUP_MODEL=deepseek-v4-pro

STORY_ROUTE=deepseek,deepseek-backup
STORY_ROUTE_STREAM=cursor,deepseek
STORY_ROUTE_AFFAIR=cursor,deepseek-backup
STORY_ROUTE_PORTER=deepseek,deepseek-backup
```

`STORY_CURSOR_MODELS` 可以填多个模型 ID，用英文逗号分隔。第一个在路由里写 `cursor`，其余写 `cursor/模型ID`。例如第二个 ID 是 `abc`，直播剧就可以配置 `STORY_ROUTE_STREAM=cursor/abc,cursor,deepseek`。

文游通过 Cursor 使用 `grok-4.7` 时选择 256K 上下文、低推理、快速模式，以缩短首段正文等待时间。登录玩家打开使用这个型号的剧本时，网关提前创建一个空白会话。玩家提交行动后才发送剧情，每个会话只处理一个回合。闲置 90 秒会释放。其他 Cursor 型号沿用各自的默认参数。

独立的 xAI 与 OpenAI 账号也可以接入。分别设置 `XAI_API_KEY` 和 `STORY_GROK_MODEL`，或 `OPENAI_API_KEY` 和 `STORY_CODEX_MODEL`。选择账号已开通、支持 Responses API 结构化输出的模型，路由中分别写 `grok` 和 `codex`。Cursor 密钥只填在 `CURSOR_API_KEY`。[xAI 结构化输出](https://docs.x.ai/developers/model-capabilities/text/structured-outputs) · [OpenAI 开发者平台](https://platform.openai.com/)

保存后在服务器执行：

```bash
sudo systemctl restart trpg-ai-gateway
curl --retry 8 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:3001/health
```

登录[剧情·文游](https://issane.cn/apps/story-house/)并选择剧本。检查「续写作者」显示的默认值，提交一次行动。管理员可在「日志管理」点当天柱子、展开对应故事会话，核对实际调用过的提供商和模型。健康检查只验证服务启动。

## 剧本路由

每个剧本先读自己的 `STORY_ROUTE_*`，再读全站 `STORY_ROUTE`，最后补上其他已启用的作者。取首个已配置的作者作为默认。玩家可以从下拉框指定首选作者，同一存档记住该选择。

| 剧本 | 环境变量 |
| --- | --- |
| 空床的呼叫铃 | `STORY_ROUTE_ROOM_BELL` |
| 末班渡轮早走了七分钟 | `STORY_ROUTE_FERRY_CLOCK` |
| 照片里多出一扇门 | `STORY_ROUTE_MIRROR_PRINT` |
| 第十四行是谁改的 | `STORY_ROUTE_FOURTEENTH_LINE` |
| 直播模拟器 | `STORY_ROUTE_STREAM` |
| 力工·搬运日结 | `STORY_ROUTE_PORTER` |
| 力工·恋爱开销 | `STORY_ROUTE_PROVIDER` |
| 危险关系模拟器 | `STORY_ROUTE_AFFAIR` |
| 返场那首歌，唱给谁听 | `STORY_ROUTE_ENCORE` |
| 夜班店员 | `STORY_ROUTE_NIGHTSHOP` |
| 恋综 | `STORY_ROUTE_DATING_SHOW` |
| 大二那年 | `STORY_ROUTE_CAMPUS` |
| 末班车 | `STORY_ROUTE_TRAIN` |
| 巷口书摊 | `STORY_ROUTE_STALL` |
| 岛上代笔人 | `STORY_ROUTE_LETTER` |

普通模式下，Grok（含 Cursor 接入）每次尝试最多等 90 秒出现首段正文，其他模型为 60 秒。首字出现时，当前场景显示逐字正文，并锁定当前作者，之后不限停写时间。玩家主动收尾时使用「续写作者」当前选中的模型。回合内触发自动结局时，由实际写出该回合的作者继续写终章。

首字前超时、上游报错或校验失败时，按路由选下一个不同型号，静默再试一次。已显示正文后发生错误，页面保留草稿，评分和存档保持在上一次成功提交。可以点击「重新生成本次对话」重试，也可以重新选择作者。重写已保存的回合会沿用原行动和回合开始时的状态。只允许重写当前回合。成功后原位替换，沿用同一局编号和回合数。之前的回合只供回看。

管理员在账号中心的「全部文游记录」可按局删除。点击「删除对话记录」后核对玩家、剧本和局号，再确认删除。若该局有新进度，需要刷新并重新确认。删除操作保留在审计日志中。
