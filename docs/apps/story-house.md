# 剧情·文游的模型配置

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
| 出轨模拟器 | `STORY_ROUTE_AFFAIR` |
| 直播模拟器 | `STORY_ROUTE_STREAM` |
| 力工·搬运日结 | `STORY_ROUTE_PORTER` |
| 力工·恋爱开销 | `STORY_ROUTE_PROVIDER` |
| 夜班店员 | `STORY_ROUTE_NIGHTSHOP` |
| 恋综 | `STORY_ROUTE_DATING_SHOW` |
| 大二那年 | `STORY_ROUTE_CAMPUS` |
| 末班车 | `STORY_ROUTE_TRAIN` |
| 巷口书摊 | `STORY_ROUTE_STALL` |
| 岛上代笔人 | `STORY_ROUTE_LETTER` |

每次提交最多等 60 秒出现首段正文。首字出现时，构思页切到当回合阅读页，并锁定当前作者，之后不限停写时间。玩家主动收尾优先使用 DeepSeek。流式回合触发自动结局时，已开始写作的作者继续写终章。

首字前超时、上游报错或校验失败时，按路由选下一个不同型号，静默再试一次。已显示正文后发生错误，页面保留草稿，评分和存档保持在上一次成功提交。可以点击「重新生成本次对话」重试，也可以重新选择作者。重写已保存的回合会沿用原行动和回合开始时的状态。只允许重写当前回合。成功后原位替换，沿用同一局编号和回合数。之前的回合只供回看。

构思动画参考 [SpinKit](https://github.com/tobiasahlin/SpinKit) 与 [CSS Spinner](https://github.com/loadingio/css-spinner) 的纯 CSS 运动设计，书架与阅读视图参考 [Foliate](https://github.com/johnfactotum/foliate) 的书库与专注阅读布局。
