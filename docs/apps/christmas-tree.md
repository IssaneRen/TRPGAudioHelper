# 圣诞·树技术方案

2026-12-22 开始开发多人交换礼物版。子应用位于 `apps/christmas-tree/`，访问路径为 `/apps/christmas-tree/`。这版以受邀成员交换礼物为主，手势交互的对象改为带有送礼者头像的礼盒。原个人创作方案保留在后文，照片编辑、视频导出与免登录公开分享留待后续，不能绕过这里的邀请权限。

## 多人交换礼物

1. 站点登录账号是角色的唯一标识。列表展示全站圣诞树和我的树，未获邀请只可见概要。创建后跳转到自己的树，唯一约束防止重复创建。链接通过 `?tree=<id>` 定位，刷新仍要重新鉴权。
2. 树主和站点管理员可搜索、多选和移除成员，树主一直在场。管理员可以管理所有树，只有加入后才能参与送礼抽奖。取消邀请不抹除已经送出的礼物、抽取和剩余机会。
3. 每次送出一个盒子获得一次本树机会。礼物名称可选，最多 60 字，贺卡可选，最多 300 字。未填写贺卡时使用花体 Merry Christmas。服务端从会话取得送礼者，礼盒只向成员显示昵称及头像，抽中后只有收件人可读礼物名称和贺卡。查看记录可重新打开自己的贺卡。
4. 树主或管理员切换抽奖。抽奖期间仍能送礼。用 SQLite 写事务校验权限、模式、机会和未抽走的他人礼物，记录唯一收件人，失败不扣次数。赠送和抽取带独立请求 ID，网络重试复用原 ID。服务器确定结果，客户端动画只负责揭晓。抽取时暂停刷新，完成后对齐最新记录，减少并发覆盖。
5. 场景使用同一套主题渲染器，按需加载。参考 [Three.js 开箱演示](https://discourse.threejs.org/t/a-simple-box-that-opens-and-closes/89492) 的拆件方式及 [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) 的批量绘制。头像映射在盒面，灯光从候选礼盒间扫过，最终礼盒飞到镜头前，盒盖和蝴蝶结抬起，纸卡从中展开。八音盒用 Web Audio 合成传统曲调，用户操作后开启。支持减少动态效果和无摄像头交互。
6. 同域 `/site-api/api/christmas` 由 Nginx 转到独立网关 `/api/christmas`。树、成员、礼盒及抽取结果都存入现有站点账号库。先更新网关再发前端，验证管理员、树主、受邀者、未邀请者四类身份和多端并发。检查主备份清单与还原后记录数。

### 礼物管理

树主或站点管理员点树下的头像或「邀请」，再点「礼物管理」。全员默认上限留空表示不限，选中成员后可以单独设置，清空个人上限则沿用全员默认。填 0 暂停送礼。每棵树独立累计，已抽走的也计入上限。调低上限保留原礼物，移除后重新邀请保留个人设置。

选中送礼人后，按挂上顺序删除一份或全部未抽礼物，确认后同步删除对应贺卡，释放送礼名额并扣回抽奖机会。已用的机会由后续补挂抵扣。已抽走的礼物、贺卡和记录不变。管理者只能看到送礼人和礼盒顺序。批量删除只处理确认时选定的礼盒，期间若有礼盒已被抽走或删除，整批取消。

### 抽取和演出

每人的机会等于本树送出数减去已抽到数。候选仅含别人送出、目前没人领的礼盒。若某人的剩余机会恰好要用完所有非本人礼盒，其他人先在他送出的礼盒中随机抽取，避免最后一人被迫面对自己的礼物。例如甲送两份、乙丙各一份，乙和丙应各取一份甲的，甲才能取走乙和丙的礼物。数量失衡时允许继续送礼，抽不到时保留机会。

手势在主动授权后启用。张开手掌散开，握拳收拢，移动手掌旋转，捏合拉近礼盒，松开归位，双掌展开触发烟花。也可直接拖动、双指缩放、点击礼盒或空白处。摄像头切到后台即关闭。列表每 10 秒、房间每 5 秒更新，隐藏时暂停。WebGL 不可用时仍可通过静态界面送礼、抽奖和读卡。

| 抽取阶段 | 发生的事 |
| --- | --- |
| 0–2.5 秒 | 树的灯光压暗，聚光灯在非本人礼盒之间逐渐减速，最终照亮服务端选中的礼盒。 |
| 2.5–4.16 秒 | 礼盒旋转飞近，盖子和蝴蝶结抬起，星光迸发，八音盒奏出提示音。 |
| 开盒后 | 展开带署名的贺卡。底部可查抽奖记录，收件人可重看。系统开启减少动态效果时缩短演出。 |

### 构建与验收

- 子应用使用 Node 22.19+，在 `apps/christmas-tree/` 执行 `npm ci`、`npm test`、`npm run build`。开发时 `CHRISTMAS_GATEWAY` 指向本地网关根地址，执行 `npm run dev`，使用站点会话。仅本地开发和预览服务使用该代理。
- 网关在独立仓库 `trpg-ai-gateway/`，入口为 `src/server.ts`，规则在 `src/christmas/trees.ts`。在该仓库执行 `npm run type-check`、`npm test` 和 `npm run build`。主站根目录执行 `pnpm build`，核对 `dist/apps/christmas-tree/` 包含本地模型、WASM、字体和图标。手势模型和运行库只在开启手势后请求。
- 上线时先发布网关，再发布主站并更新 [备份脚本](../../scripts/issane-backup)。按[迁移清单](../ops/storage-and-migration.md)核对五张表。在不同账号间检查同一机会并发抽取、拒绝未受邀直链、抽奖中途刷新、默认及自定义卡片重看、移除后重新邀请恢复机会。真机上核对摄像头授权、横竖屏和触控。

<details>
<summary>首页雪夜插画的生成记录</summary>

使用内置 ImageGen 生成原创插画，压缩为 [noel.webp](../../apps/christmas-tree/public/noel.webp)。树内的场景、礼盒和灯光由 Three.js 实时绘制。插画提示词原文如下。

> Original hand-painted gouache illustration, a panoramic wide 2.5:1 cinematic Nordic Christmas night landscape for a premium vintage holiday card. No text, no border, no lettering. A magnificent warmly lit Christmas fir outdoors with many gold fairy lights, a brilliant eight-pointed golden star, red and gold baubles, little wrapped gifts at its foot, surrounded by snowy layers of pine forest. Main tree located at 71% from left, top at y 14%, base y 86%. A tiny Alpine village glowing with little amber windows on the snow, little church belltower, to the right in distance, moonlit misty snowy mountain peaks and stars. IMPORTANT left 42 percent is dark quiet negative space with dark petrol teal winter night sky and only the faintest silhouettes of pines. Blend naturally toward the brighter right. Snowy ground fades to extremely dark pine green in bottom foreground, dark fir silhouettes frame both edges. Strong chiaroscuro, deep blue green and emerald night, jewel-like golden light, warm crimson accents, softly textured paper, exquisite tiny painterly details, romantic, enchanting, nostalgic European Christmas storybook print. No people. Full bleed landscape illustration only.

</details>

## 初版个人创作构想

### 体验与交互

打开即显示全屏星空和落雪。点亮第一颗星后，粒子沿螺旋从地面生长，灯带依次点亮，树顶亮起，出现收件人和祝福语。成树后缓慢旋转，操作面板自动收起。可跳过、重播或直接进入编辑。音乐由用户点击后启动。

| 操作 | 场景变化 | 无摄像头操作 |
| --- | --- | --- |
| 握拳 | 照片、装饰与粒子收拢成树 | 点击收拢 |
| 张开五指 | 树散开成星云和照片墙 | 点树或点击散开 |
| 移动手掌 | 按位移旋转视角 | 拖动旋转，双指或滚轮缩放 |
| 指尖捏合 | 高亮并拉近最靠近指尖的可见照片 | 点击照片 |
| 松开 | 照片回到原位置 | 点击空白处 |
| 双手比心 | 爱心聚合，打开隐藏祝福信 | 点击树顶 |
| 双手展开 | 播放烟花，结束后收拢回树 | 点击烟花 |

握拳、张掌、移动、捏合和松开优先实现。双手动作需经过持续时间判定，每次触发后等待手势复位，降低误触。捏合前显示候选照片，抓取后锁定目标。手部短暂离开画面时保留当前场景。没有照片时允许纯粒子演出。

预设鎏金圣诞（墨绿、金色辉光、红球与糖果）、粉色星河（粉白粒子、光带与爱心）、冰雪幻境（冰晶、银灯与极光）、暗夜星辰（金色星尘、星云与倒影）。切换主题保留照片、文字和音乐。支持自定义背景和粒子颜色、树顶星星/爱心/雪花/皇冠、飘雪、灯光、烟花、转速和密度。

### 前端架构

- Vite、TypeScript、Three.js 与 WebGL。树形和星云分别保存目标位置，用着色器做粒子插值，装饰物使用实例化绘制。照片使用单独贴图，射线拾取结合屏幕距离选择目标。辉光按画质开启。离开页面释放摄像头、纹理、音频和动画循环。
- 将场景状态与输入分离。手势、鼠标、触屏和自动播放均发送相同动作，演出途中可进入自由操作。用户主动开启手势后才加载 MediaPipe Hand Landmarker 并申请摄像头，识别完全在本地进行。拒绝授权或加载失败时保留触屏和鼠标操作。
- 按帧耗时调整像素比、粒子数量、辉光和识别频率，切到后台暂停。WebGL 不可用时展示静态贺卡。首屏独立于识别模型和用户媒体加载。部署前用已连接的真机验证横竖屏、低性能档、发热与摄像头权限拒绝场景。
- 编辑器支持批量导入、排序、删除照片、逐张说明、姓名、祝福、署名、隐藏信件、音乐及音量。导入时缩放照片并释放原图纹理，草稿写入 IndexedDB。海报由画布合成，视频在本机录制，按浏览器编码能力选择格式，不支持时仍可导出海报。

### 分享和存储

1. 本地模式默认不上传素材。普通链接只携带用户明确选择分享的主题和短文案，避免把私密信件、照片或音频写入 URL。接收者无法读取创作者的本机草稿。含照片的离线成品可导出海报或视频。
2. 云端模式由现有 Gateway 和网站账号管理。登录创建，预览并确认上传压缩后的素材，生成随机礼物 ID。访客通过 `/apps/christmas-tree/gift/<id>` 免登录欣赏，可设置访问密码、过期时间，作者可撤销和删除。媒体使用受控接口，限制容量及访问频率，校验文件类型，清除图片定位信息，过期后回收媒体。摄像头画面始终留在本机。
3. 按每份 20 张、每张 300 KB 估算，100 份约 600 MB，1000 份约 6 GB，音乐与备份另计。开发云端功能时确定配额、持久化位置与备份策略，同步更新迁移清单和备份脚本。静态版本无需新建后端服务。

### 实施顺序与验收

1. 四套主题、开场演出、基本手势、照片、音乐、触屏和鼠标。验证收拢、散开、定向抓取、释放的完整循环，摄像头关闭时仍能操作。
2. 编辑器、本地草稿、双手彩蛋、信件、烟花、重播、海报和视频导出。验证刷新后草稿恢复、导出无编辑控件和主题切换不丢内容。
3. 云端礼物和作品管理。验证跨设备访问、密码、过期、撤销、越权访问、子路径刷新和容量限制。按[应用维护说明](README.md)接入目录与构建，单独安排上线。

设计参考：[手势照片树](https://github.com/echoezy9527/christmas-tree-generated-by-gemini-3)、[旋转粒子树](https://github.com/ZekangLi-Zico/Christmas-Tree)、[定制分享案例](https://forum.trae.cn/t/topic/612743)。使用第三方代码或素材前核对许可与署名要求。
