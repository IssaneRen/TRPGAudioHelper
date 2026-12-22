# 网页应用维护

[正式应用目录](https://issane.cn/apps/)的页面由主站 React 路由提供。应用各自独立构建，统一存放在 TRPGAudioHelper 仓库。

| 要做的事 | 开发位置 |
| --- | --- |
| 管理模组资料和封面、查生产数据路径、整站备份及换机 | [文件位置与迁移清单](../ops/storage-and-migration.md) |
| 管理网站账号、周报与战报权限 | [全站账号](site-accounts.md) |
| 配置剧情·文游的续写作者与 API 密钥 | [文游模型配置](story-house.md) |
| 修改目录里的应用名称、顺序、图标或占位 | [应用目录配置](../../src/pages/AppsDirectory/index.tsx) |
| 维护圣诞·树、邀请名单、礼物与抽奖 | [技术方案](christmas-tree.md) · [子应用](../../apps/christmas-tree/) · 独立网关 `/api/christmas` |
| 修改「阅读·书」的页面、交互或数据 | [apps/xinzhi-reader/](../../apps/xinzhi-reader/) |
| 修改「写作·笔」的页面、交互或数据 | [apps/writing-pen/](../../apps/writing-pen/)，产品文档见 [docs/apps/writing-pen/](./writing-pen/PRD.md) |
| 修改阅读器首页标题、副标题、署名 | [FlowPage.tsx](../../apps/xinzhi-reader/src/pages/FlowPage.tsx) |
| 修改阅读器网页及手机桌面图标 | [public/](../../apps/xinzhi-reader/public/) 下的 `reading-*.png`，引用见应用的 `index.html` 和 `public/manifest.json` |
| 维护「美学·画」 | [作品清单](../../apps/gallery/public/works.js) 按数组顺序平铺。新增作品时追加一项，填写唯一的 `id`、`title`、`thumb`、`image` 和可选的 `alt`。图片可放在 `apps/gallery/public/media/`，也可使用 HTTPS 图片直链。 |

## 从哪里开始

1. 目标仓库为 `git@github.com:IssaneRen/TRPGAudioHelper.git`。本机主仓路径为 `/Users/hongfei_ren/workspace/lucius_vibe_coding/TRPGAudioHelper`。
2. 先检查 `git status` 和已有 worktree，再执行 `git fetch origin`，从最新 `origin/master` 建工作分支。保留主工作区已有改动。
3. 旧 `lucius_reading/` 目录只作参考。阅读器后续改动都在 TRPGAudioHelper 的 `apps/xinzhi-reader/` 进行。

目录里的应用包含 `href`、`icon` 和 `summary`。新增应用时，在 `apps/<英文短名>/` 保留依赖锁文件和 `build` 命令，确保资源、路由和 PWA 清单能从应用子路径访问，再把入口加到目录。根 [build-apps.mjs](../../scripts/build-apps.mjs) 会把子应用产物放入 `dist/apps/<英文短名>/`。

## 构建、发布和验证

- 只改阅读器时，可在 `apps/xinzhi-reader/` 运行 `npm ci`、`npm run build`。同时改目录和阅读器时，在仓库根运行 `pnpm install --frozen-lockfile`、`pnpm build`。临时预览用完即停。
- `master` 推送目前会触发全量发布，目录和子应用路径还会触发静态覆盖发布。仅在用户授权上线时推送会触发发布的分支。
- 目录和现有子应用的静态改动可以合成一个版本。已获上线授权并且本地构建通过后，可在本次推送的最新提交注明 `[skip ci]`，确认远端 `master` 是预期提交，再从 `master` 手动触发一次 [Deploy static overlay](https://github.com/IssaneRen/TRPGAudioHelper/actions/workflows/deploy-static-overlay.yml)。它会一起发布主站入口、静态资源和 `apps/`，沿用现有 Nginx 配置。涉及 Nginx 或 HTTPS 配置时，先核对现网及 [全量发布配置](../../.github/workflows/deploy.yml)。
- 如果本次原定使用 SSH 直传，但遇到认证失败、主机校验失败或权限不足，立即暂停，报具体错误并等用户答复。改用 GitHub Actions 或重新尝试其他认证方式须获得用户授权。
- 发布后打开正式 `/apps/`，点击应用卡并刷新子页。注意线上 `/apps/` 由主站处理，仅上传静态 `/apps/index.html` 无法替代主站路由。验证桌面和手机显示，检查图标与清单文件的 MIME 类型，并用阅读器 HTML 的 `app-version` 与本次发布提交核对。文档提交不需要触发站点发布。

阅读器的备份、存储和回滚细节见[阅读·书维护说明](xinzhi-reader.md)。

## 血染·多邻国

入口为 `/apps/clocktower-quiz/`，接口由独立网关的 `/api/clocktower` 提供。配套更新网关后再发布主站。试卷册初始为空，每份原始附件整理为一个 UTF-8 JSON 文件，保留原题序与选项顺序。管理员在试卷册选择「导入试卷」。文件名用作唯一标识，导入成功后原卷保留，改版另用新文件名，历史答卷仍对应原题。

文件顶层为 `{"title":"试卷名称","questions":[...]}`。每题填写 `prompt` 和 `type`。选择题用 `choice`，提供字符串数组 `options`，多选另加 `"multiple":true`。判断题用 `boolean`，选项固定为「正确」「错误」。简答题用 `short`，填空题用 `fill`。顶层可填 `instructions` 保存整卷共用的前提。交卷前可点「上一题」回看、补答或修改答案和思考过程，翻题时保存本题修改。每种题型都可展开「写下思考过程（选填）」。点「留空并继续」会保存思考过程并跳到下一题，答卷中标为「已留空」，批改人可查看。每文件最多 500 题，文件小于 1 MB。答卷按北京时间显示至分钟，同一分钟提交的多份答卷独立保存。批改时可标正确、待商榷或写批注，每次追加均保留。

背景取自 Charles Meryon 的公版铜版画《巴黎钟楼》，本地压缩为 WebP。[大都会艺术博物馆藏品](https://www.metmuseum.org/art/collection/search/371707) · [Micaela Dawn 的《血染钟楼》规则书插画](https://www.behance.net/gallery/82420927/Blood-on-the-Clocktower-Rulebook-Illustrations) · [暗流涌动主题参考](https://wiki.bloodontheclocktower.com/Trouble_Brewing)

## 视频·创作

入口为 `/apps/video-studio/`，在登录后的应用目录可见。开发和数据维护见 [视频·创作](video-studio.md)。网关是独立仓库，先准备私有素材并上线网关，再发布主站和子应用。
