# 写作·笔 技术评审

> 评审结论先行：**通过**，按以下约束实施。

## 1. 技术选型

| 项 | 选择 | 理由 |
| --- | --- | --- |
| 构建 | Vite 8 + React 19 + TS（与 xinzhi-reader 同版本线） | 仓库既有子应用先例，工具链零新增 |
| 路由 | 不用路由库，顶层 `view` state 切换（写作/大纲/图谱/设定/灵感/统计） | 单页应用内部视图切换，无 URL 需求；base 已由 Vite 处理 |
| 状态 | Zustand（单个 store，persist 到 localStorage，key `writing-pen:v1:<bookId>` 多 key 分书） | xinzhi-reader 同款；避免引入 redux |
| 图谱/连线 | 手写 SVG + pointer events（无 reactflow/d3） | 依赖最少、可控性最高，节点数 <200 无性能问题 |
| 编辑器 | 受控 `<textarea>` + 防抖持久化 | 首期不做富文本，规避 contentEditable/BlockNote 复杂度（BlockNote 属另一会话范畴，勿混用） |
| 图标 | 内联 SVG 组件（约 12 个） | 不为 12 个图标引入 lucide（xinzhi-reader 用了 lucide，可选；先用内联保持零依赖，体积更小） |
| 样式 | 手写 CSS（CSS variables 主题），CSS Modules 可选 | 子应用独立，无 tailwind（主站 components.json 不适用于子应用） |

## 2. 与仓库集成点（最小侵入）

- 新增 `apps/writing-pen/`（独立 package.json + package-lock.json + vite.config.ts）。
- 主站仅改 `src/pages/AppsDirectory/index.tsx`：writing 占位 → 正式项 `href: "/apps/writing-pen/"`、icon、summary。
- 新增图标文件 `apps/writing-pen/public/pen-icon-192.png`（512 亦备）；构建产物自动含。
- `scripts/build-apps.mjs` 零改动（目录扫描式）。
- 根 `pnpm build` 会经 build-apps.mjs 顺带构建子应用 —— 需确认根 build script 已包含（xinzhi-reader 已接入，同机制）。
- 不触碰：content-admin、博客编辑器、Wiki、阅读器（避开 sess_1e6e755b 的工作面）。

## 3. 数据与持久化

- 每书一个 localStorage key：`writing-pen:book:<id>`；书架索引 `writing-pen:index`。
- 写入时机：编辑防抖 1s；结构性操作（增删改节点/事件）即时写入。Zustand persist 的 partialize 只存本书数据。
- 导出：`Blob` 下载 `书名.writing-pen.json`；Markdown 导出按卷/章拼接 + 档案附录。
- 导入：`<input type=file>` + JSON schema 校验（meta.app === 'writing-pen'，schema 1）→ 确认后整书写入。
- 容量护栏：单 key > 4MB 时在统计页提示导出备份。

## 4. 图谱连线实现要点

- 两层结构：`<div class=canvas>`（transform: translate/scale）内含 `<svg class=edges>` 与节点 `<div>` 层；边坐标 = 节点中心 + 锚点偏移。
- 拖拽：pointerdown 节点 → setPointerCapture → 移动 delta / zoom 换算；连线：锚点 pointerdown 进入 linking 状态，pointermove 画虚线预览，pointerup 落在节点上 → 打开类型选择 popover。
- 贝塞尔：`M x1,y1 C x1+dx,y1 x2-dx,y2 x2,y2`（dx = max(40, |x2-x1|*0.4)）；标签取曲线中点 `getPointAtLength(len/2)` 或近似 (x1+x2)/2。
- 事件卡矩阵连线同理，但坐标由 DOM getBoundingClientRect 相对矩阵容器计算，滚动/重排后重算（useLayoutEffect + ResizeObserver）。

## 5. 测试与验收（开发自测）

- `npm run typecheck`（tsc --noEmit）+ `npm run build`（子应用）；根 `pnpm build` 全量。
- 浏览器手工过 PRD 验收清单 8 条；用 browser-use 对 localhost preview 截图核对 UI 稿关键项（图谱连线、矩阵连线、导入导出）。
- 回归：主站 `pnpm build` 产物 dist/apps/writing-pen/ 存在；/apps/ 页面渲染正常。

## 6. 提交与发布顺序

1. worktree 内 feat 提交（子应用骨架 → 各模块 → 目录接入 → 文档）。
2. 本地构建 + 自测通过 → handoff 更新。
3. **征求用户授权部署**（deploy-direct.sh 直传或 GitHub Actions static overlay）；授权后部署并线上验证。
4. 验证通过 → 合并策略：fast-forward feat/writing-pen-app → master 推送（推送触发发布，需授权）→ 删 worktree 与分支。

## TRPG 设定共写桌

书架的「TRPG 设定共写桌」使用全站账号。每个账号可建一桌，由桌主按账号 ID 邀请成员。个人手稿仍在原浏览器。共写桌的便笺与地图单独存入网关 SQLite，迁移时随账号库备份。上线顺序为先网关、后写作子应用。

| 开源方案 | 对这张桌的取舍 |
| --- | --- |
| [Yjs](https://github.com/yjs/yjs) | 采用。便笺使用共享文本，每个地图对象单独存取，同步增量可重试。 |
| [Automerge](https://github.com/automerge/automerge) | 同样能合并离线编辑。本项目选 Yjs，可通过 y-quill 直接同步 Quill 富文本。 |
| [y-websocket](https://github.com/yjs/y-websocket) | 适合推送协作更新和在线状态。这版复用网关 HTTP 会话，约每 1.2 秒拉取变化。 |
| [Konva](https://github.com/konvajs/konva) | 提供 Canvas 图形和拖拽。这版地图只有几个图元，直接使用 SVG 与 Pointer Events。 |
| [Excalidraw](https://github.com/excalidraw/excalidraw) | 完整白板的工具和交互多于本次需求，未引入。 |

2026-12-02 在现网机器的临时目录单独运行测试网关，使用回环 HTTP、临时账号和数据库。初始文档 66,850 字节，含 40 个地图标记。四个客户端各循环 32 次，每轮追加文字、读取增量后等待 250 毫秒。128 次写入全部找回，写入 P95 为 30.96 毫秒，读取 P95 为 27.12 毫秒。这是低负载时段的短测，公网延迟和其他服务高峰需另计。

浏览器回归覆盖四个账号同处输入、同时绘图、拖动同步、断线补传、撤销访问权限以及手机宽度重新打开。待传修改按账号与桌号暂存在本机，重新打开后在通过权限校验时补传。每桌服务端文档上限 2 MiB。

正文、地图、团后记录、角色和地点跟随共享草稿同步。「存为新阶段」追加一份完整的只读快照，团前准备也可以单独命名。「修订最新阶段」会覆盖最后一份快照，确认前会提示。网关同时核对草稿修订号、最新阶段号与存档版本，再在同一 SQLite 事务内复制草稿。阶段沿用原有集号。时间轴按新到旧排列，草稿对比最新阶段，历史阶段对比前一阶段。正文合计超过 3 万个 UTF-16 单元时按前后两版展示，避免大段重写时阻塞页面。

素材库按桌共享。桌主和成员可查看和上传，上传者及桌主可删除。PNG、JPEG、WebP、GIF 通过已登录的共写接口传输，单图上限 1 MiB、6400 万像素，每个账号每桌最多存放 80 MiB，删除后释放用量。图片保存在账号库 `fu_assets`，由网关在写入事务内检查权限和额度。图片独立于阶段快照和草稿容量。缩略图页按需读取原图，每页 24 张。

交互参考了 [VS Code 的提交历史](https://code.visualstudio.com/docs/sourcecontrol/overview)、[Inkscape 的重叠对象轮选](https://lists.inkscape.org/hyperkitty/list/inkscape-devel%40lists.inkscape.org/thread/C4QBCVJ5GRYRLJELLFSYLD4B76JSE7LM/) 和 [Uppy 的图片上传面板](https://uppy.io/docs/dashboard/)。地图可重复点击同一位置切换对象，或从列表直接定位。

### 世界地图

进入共写桌后点「世界地图」，或在桌链接末尾加 `&view=atlas`。底图来自本桌素材库，按相同地理范围对齐。可左右划分、透明叠加或查看像素差异。像素差异包含画风和压缩差异。图层显示、缩放、区域选择仅在本地生效。

「管理图层」可读取与首版世界地理图相同结构的 HTML，只解析 JSON 中的地理说明及对应 SVG 多边形，坐标系为 `26 60 1322 970`。原页面的脚本和外部资源不会加载。地图地标和区域笔记独立于抽象地图。保存新阶段会记录两张地图，阶段摘要逐项列出图层、区域、地标与笔记变更。时间轴的世界地图只读。素材被草稿或存档引用时不能删除。运行 `node --experimental-strip-types --test scripts/atlas.test.mjs` 检查解析和阶段对比。

世界地图采用虚构经纬度。全图左上角为西经 180°、北纬 90°，右下角为东经 180°、南纬 90°，图心为零点。所有底图沿用同一范围。经度为 `360x - 180`、纬度为 `90 - 180y`，其中 x、y 是从左上角起的宽高占比。经纬网、选点与输入定位仅影响本地视图。

在「经纬度定位」粘贴地图读数（如 `13.05°E，24.42°N`），或按经度、纬度顺序输入十进制数（如 `13.05, 24.42`，西经、南纬用负数），按回车或点「定位」。手输定位和鼠标选点后都可点「保存为地标」，自动同步到共享草稿，随阶段存档保留。点击图上标记或侧栏地标可回到原位。「显示地标」只影响本地显示。

在「剧情与角色」点「从地图选点」，点选地图或输入经纬度，填写地点名后点「记入本次剧情」。地点按 `地点名（12.34°E，56.78°N）` 的格式追加到 `sessionPlaces`，每行一处，零度省略方向，右括号后可补充说明。保留坐标格式即可在地图与时间轴中定位。新阶段继承当前草稿，可直接编辑或删除地点行，已保存的旧阶段不变。长期地标继续使用 `atlasPins`，不随剧情地点删除。

在「设置比例尺」填入东西宽度，首次按底图宽高比计算南北距离。两者以公里为单位保存在现有 Yjs 快照的 `sessionConfig.atlasScale`，同桌各层共用。后续调整按已存图幅等比缩放。历史阶段读取各自的值，未设比例尺的旧图不默认赋值。地图按平面量直线距离，经纬度用于定位。比例尺随缩放变化，测距和城图换算仅在本地显示。

《花与魔法与猫》第一版图幅为东西 1080 公里、南北 792 公里，每经度 3 公里，每纬度 4.4 公里。城图横向 50 格，若画 5 公里宽，每格代表 100 米。地图上的建筑图标只表示位置。
