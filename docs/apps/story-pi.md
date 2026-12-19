# 剧情·文游的 Pi 接入

网关使用 [Pi Agent Core 1.10.0](https://github.com/earendil-works/pi/blob/v1.10.0/packages/agent/README.md) 和 [Pi AI 1.10.0](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/README.md)。它们在服务器进程内运行。玩家仍使用原来的「续写作者」和[剧本路由](story-house.md)，无需另配 Pi 密钥、帐号或存档目录。

## 启用与回退

构建机和启用 Pi 的网关用 [Node.js 22.19 或更新版本](https://github.com/earendil-works/pi/blob/v1.10.0/packages/agent/package.json)。满足条件时默认启用，首次请求文游作者才加载。生产环境原有的 Node 22.16 至 22.18 可继续使用原生通道。需要临时停用时，在网关环境文件里设置 `STORY_PI=0` 并重启，删除该变量并重启即可恢复。两条通道共用服务端关卡判定。

## 每次续写的边界

- 网关 `src/story/game.ts` 与 `src/story/campaign.ts` 组装当前剧本的规则和本局数据，保存进度、校验判分与处理重试。剧本、证物和结果以服务端判定为准。
- `src/story/providers.ts` 将各个已配置作者的文游 JSON 请求交给 `src/story/pi.ts`。每次只接收一条系统规则和一条用户数据。玩家文字保留在 JSON 里。每次执行单独建立上下文，工具列表为空，模型输出只作为文本返回。没有跨局记忆、Shell、文件操作或额外的工具轮次。
- 旧局叙事历史序列化后超过 24,000 个 UTF-16 码元时，Pi 的 `transformContext` 按时间从早到晚缩短长段正文，保留每段结尾约 180 个码元。玩家行动、数值、已确认的线索和原始存档原样保留。24,000 是开始压缩的阈值，保留字段本身可能超出它。长局中较早的对白细节可能因此不再出现在模型上下文中。
- 自定义 `streamFn` 调用原客户端，沿用代理、结构化响应、请求取消和作者审计。Pi 只转发文字事件。文游请求使用私密模式，Pi 不写第二份会话、提示词日志或遥测记录。原客户端仍会把生成所需的本局上下文发给选定作者。
- 一次 Pi 调用只发起一次底层生成。备用作者重试和单独的终章仍按剧本原有流程计费。模型费用以各服务商的实际用量为准。

## 成本与验证

本机完整安装 Pi 约新增 104 MiB 开发依赖，包含多个未用到的模型 SDK。按照 [Pi 的打包说明](https://github.com/earendil-works/pi/blob/v1.10.0/packages/ai/README.md#bundling-and-tree-shaking)，`pnpm build` 用 esbuild 将网关使用的部分编入 `dist/story/pi.js`，约 144 KiB，gzip 后约 33 KiB。Pi 和 esbuild 放在开发依赖中。生产部署须先完整安装并构建，再按现有流程执行 `pnpm prune --prod`。单独运行 `tsc` 不会打包 Pi。

本机 Node 24.22.3 对编译产物执行一次预热、500 次短输入模拟调用，中位耗时约 0.018 ms，P95 约 0.09 ms。这项测试隔离了网络和模型耗时，没有请求付费模型。验证时用 pnpm 10 的生产依赖清单检查依赖范围，并通过独立的 data URL 加载编译产物，验证无需解析开发依赖。

修改 Pi 版本或提示结构后，在网关仓库运行以下检查。测试使用模拟作者和模拟 HTTP 响应。

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run src/story/pi.test.ts src/story/game.test.ts
pnpm build
```
