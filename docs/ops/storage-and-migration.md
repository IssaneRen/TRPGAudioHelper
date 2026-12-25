# issane.cn 文件位置与迁移清单

2026-11-27 按线上 Nginx、systemd、容器挂载和应用源码核对。下表的绝对路径都在生产服务器。新增上传目录、服务或数据库时，同时更新本表和 [整站备份脚本](../../scripts/issane-backup)。

| 内容 | 日常维护入口 | 生产位置及迁移要点 |
| --- | --- | --- |
| 模组名称、规则、人数、时长、作者、简介、封面 | 管理员登录 → TRPG 工具箱 → 模组手记 → 任选一本 → 编辑资料与封面 | 主数据在 `/var/www/trpg-content/wiki/entities/modules.json`，保存时同步生成 `wiki/index.json`。评价关联固定的模组 ID。Git 中的 `public/wiki/` 是发布种子。 |
| 模组封面、Wiki 插图、博客图片 | 模组编辑页可直接选图；其他图片使用「内容管理」上传 | 网页上传的公开图片在 `/home/ubuntu/public_files/gate/trpg-content/YYYY/MM/`，网址前缀 `/content-assets/`。预置模组封面在 `/var/www/trpg-content/wiki/images/studio-jackets/`。外站封面只保存 URL。 |
| 总主页和跑团页的社交账号 | [账号和二维码配置](../personal-site.md) | `/var/www/trpg-content/social/` 下的 `accounts.json` 和码图随主站内容目录备份。迁移后核对清单 `socialFiles` 及两页放大效果。 |
| 博客、战报、Wiki 词条 | 管理员 → 内容管理 | `/var/www/trpg-content/blog/` 和 `/var/www/trpg-content/wiki/`。受限战报图片在 `blog/images/report-uploads/`，权限由网关判断。内容导入前备份在 `/var/www/trpg-content/backups/`。整棵内容目录随迁。 |
| 账号、共享书评、文章评测、跑团与带团记录、TRPG 设定共写桌 | 账号管理、阅读·书、阅读·分析、模组手记、写作·笔 | `/var/www/trpg-ai-gateway/shared/workbench/accounts/accounts.sqlite`。共写正文、地图和团后草稿在 `fu_tables`，阶段快照在 `fu_archives`，成员权限在 `fu_members`，世界地图的图层引用、区域、笔记、地标和比例尺（sessionConfig.atlasScale）随草稿及阶段快照保存，底图与其他素材原图在 `fu_assets`，随账号库一并备份。迁移后对照清单 `deskCounts` 核对行数，使用桌内账号抽查图片和历史阶段。跑过和带过分别保存。 |
| 注册邀请码 | 私人工作 → 账号管理 | 账号库的 `registration_invites` 保存邀请码摘要、尾号、到期时间、人数上限和已用名额，随整库快照恢复。对照清单 `inviteCounts` 核对行数。恢复旧快照可能还原之后撤销或用完的码，重新开放注册前核对并撤销不再使用的码。 |
| FU 完整角色卡 | 共写桌 → 剧情与角色 | 账号库的 `fu_tables` 草稿及 `fu_archives` 阶段快照中，`sessionActors` 随卡保存特质、职业、伙伴、可选规则和 JPEG 头像缩略图。头像不引用素材库，原照片不上传。恢复后对照角色数量、头像及旧阶段。 |
| 服务器书库、工作台、曲库 | 阅读·书、工作台、音乐应用 | `/var/www/trpg-ai-gateway/shared/workbench/` 下的 `reader-books/`、`workbench.v1.enc.json`、`music/`。工作台恢复时要配套原网关环境密钥。私有书库审核见[书库维护说明](../apps/xinzhi-reader.md)。 |
| 世界观、NPC、对话记忆、线索授权、统计 | 各应用管理功能、网关 | `/var/www/trpg-ai-gateway/shared/` 下的 `knowledge/`、`knowledge-backups/`、`npcs/`、`chat-memory/`、`module-clue-visibility/`、`analytics/`。历史目录 `/var/lib/trpg-ai-gateway/` 存在时也备份。 |
| 阅读·分析文章目录、模组线索原文、文游剧本与旧账号凭据 | 仅在网关服务器维护，发布时继承，迁移时随当前版本备份 | 线上在 `/var/www/trpg-ai-gateway/current/data/reading/`、`data/module-clues/`、`data/story/`（含 `catalog.json` 和各剧的 `*.campaign.json`）、`data/auth/`。文章反馈在账号库。远端内嵌文章、图片依赖原站。 |
| 主站、应用代码、写作教程、静态资源 | 主仓 `src/`、`apps/`；通过 Git 发布 | `/var/www/trpg-helper/current`、`/var/www/trpg-ai-gateway/current` 均指向各自 `releases/`。备份保留当前链接和实际版本目录，包含发布目录中的运行数据、依赖和凭据配置。 |
| 梗图制作器图库 | [素材来源与维护](../apps/meme-maker.md) | 随主站版本保存于 `/var/www/trpg-helper/current/apps/meme-maker/library/`。恢复后在该目录运行 `sha256sum -c checksums.txt`，对照备份清单 `memeImageCount`。作品草稿只在原浏览器 localStorage 的 `meme-maker.work.v1.` 前缀下，服务器不备份。自选图片刷新后需重选，换机前请导出 PNG 并保留原图。 |
| 站点运行设置、路由、证书 | 服务器配置 | `/var/www/trpg-helper-config/`、`/home/ubuntu/trpg-ai-gateway.env`、`/etc/trpg-ai/`、`/etc/nginx/`、`/etc/letsencrypt/`。Nginx 的 `snippets/trpg-content-active.conf` 当前指向运行时内容。默认静态目录为 `/var/www/html/`。 |
| AI 工作台 | KP 登录 → `/agent/` | `/var/lib/issane-agent/accounts.v1.json` 保存供应商凭据、预算和聚合用量，同目录的 `conversations.sqlite` 保存对话。目录由 systemd 管理。备份须保密。代码与运行环境位于 `/opt/issane-agent/`，入口与部署见 [AI 工作台](dsh-workbench.md)。 |
| 周报 | 管理员 → 周报 | `/opt/weekly-report/current` 和目标发布目录、`/var/lib/weekly-report/`、`/etc/weekly-report.env`。Nginx 内部认证配置随 `/etc/nginx/` 迁移。 |
| 便签及附件、公开文件 | 便签页面、文件服务 | `/var/www/lucius-note/` 包含 `notes.json`、`secret.key`、`uploads/` 和 API。文件服务根目录为 `/home/ubuntu/public_files/gate/`。 |
| 系统日志上限 | systemd-journald | 2026-12-22 启用 `/etc/systemd/journald.conf.d/90-issane-size.conf`，设置 `SystemMaxUse=1G`。配置随整站备份，迁移后重启 journald 并用 `journalctl --disk-usage` 检查。 |
| 海豹骰子、NapCat、QQ（已下线） | [重新部署手册](../deploy-sealdice-qq.md) | 2026-12-22 已移除 `/opt/sealdice-dice/` 和专属 Docker 资源。保留骰子域名的 HTTPS 站点并返回 410。该目录不存在时备份清单的 `containers` 为空，恢复服务后才重新备份目录并校验 Compose 和两个镜像。恢复下线前的备份时，跳过旧骰子目录和对应反代，除非明确要恢复。 |
| 开机服务 | systemd | `/etc/systemd/system/` 中的 `trpg-ai-gateway.service`、`lucius-note.service`、`weekly-report.service`、`public-files.service` 及同名 `.service.d/`。还原后重新 enable。 |
| 写作·笔管理员云稿 | 管理员登录 → 写作·笔 → 保存到服务器 | `/var/www/trpg-ai-gateway/shared/workbench/accounts/accounts.sqlite` 中 `writing_books` 保存每位管理员的最新整书，`writing_chapters` 追加有变动的章节版本。整库一起恢复，对照备份清单 `writingCounts` 核对两表行数，用原账号检查书架和章节修改记录。 |
| 写作·笔本机稿、世界观、IF 线和阅读器本地数据 | 原设备上「写作·笔 → 更多 → 导出」整书 JSON 或「阅读·书 → 设置 → 导出备份」 | 浏览器自动保存只写入本机。管理员请手动保存到服务器，其他用户换机时携带导出文件和本地书籍原文件。共享书评和服务器书库随服务器备份迁移。 |
| 写作手稿的私有归档 | 手动保存整书 JSON、章节、导出文件及创作记录 | `/var/www/trpg-ai-gateway/shared/workbench/writing-archives/` 随网关共享目录备份。对照清单 `writingArchiveCount`，用 `sha256sum` 核对压缩包文件名末尾的 12 位摘要。解压后在「写作·笔」导入 `*.writing-pen.json`。浏览器后续修订需重新导出归档，手稿不得放入站点静态目录。 |
| 域名、IP 白名单、安全组 | 腾讯云控制台及域名解析控制台 | 单独核对 DNS、安全组、IP 访问限制和各设备出口地址。主机文件归档无法复制云侧规则。 |

## 圣诞·树

复用 `/var/www/trpg-ai-gateway/shared/workbench/accounts/accounts.sqlite`。迁移时一起保留账号、`christmas_trees`、`christmas_members`、`christmas_gifts`、`christmas_limits` 和 `christmas_removed`。礼物名称、贺卡和抽奖结果随礼物行保存，头像来自账号资料。上限表保存每棵树的默认值与个人设置，删除记录只保留树、送礼人和送礼请求编号，防止网络重试恢复礼物。恢复后对照清单 `christmasCounts` 核对五表，抽查受邀权限、送礼上限、剩余机会和私密贺卡。不要把私有数据放进静态发布目录。

## Gateway 历史业务资料

2026-12-22 清理 71 个旧发布目录时保留了进程正在运行的 `story-86bcca3`。独立归档位于 `/var/backups/issane/gateway-history/gateway-20261222-story-86bcca3.tar.gz`。目录仅 root 可访问（0700），归档和同名 `.sha256` 权限 0600。该目录随整站备份迁移，单独保留，不随顶层整站归档轮换。

归档收录旧版 `data/`、`.local/` 和 `dist/` 下的 JSON 评分配置，包含认证资料、NPC、剧本、旧统计记录和相同文件的去重副本。737 条文件记录对应 35 份不同内容。没有保存旧程序或依赖，不能用于整版回滚。归档不得进入 Git、网站目录或公开下载区。

1. 在上述目录中以 root 执行 `sha256sum -c gateway-20261222-story-86bcca3.tar.gz.sha256`。在权限为 0700 的私有目录中读取归档，避免把内容输出到共享日志。
2. 查找 `manifest.json` 的 `files` 数组，按 `release` 和 `path` 定位文件。`different` 表示当时与线上对应文件不同或线上缺少该路径。NPC 以 `shared/npcs/` 为基准，其他文件以保留版本为基准。
3. 提取 `objects/<sha256>`，核对摘要和字节数后，按原相对路径单独恢复需要的文件。先比对现有业务数据，避免覆盖新内容或重新启用旧凭据。

## 备份

日常博客/Wiki 转移可用「内容管理 → 备份 → 导出 ZIP」，包含博客、Wiki、公开上传图片。模组手记的 JSON 导出适合核对模组和评价。换服务器时运行以下命令生成完整的**服务数据包**。

```sh
ssh -o IdentitiesOnly=yes -i ~/.ssh/id_rsa ubuntu@issane.cn 'sudo /usr/local/sbin/issane-backup'
```

成品和同名 `.sha256` 在 `/var/backups/issane/`，目录权限 0700，文件权限 0600。包内有账号数据库、私有正文、密钥和证书，下线前的归档还含 QQ 数据，只交给服务器管理者。脚本按文件表复制线上当前版本，使用 SQLite 备份 API 复制标准数据库并做 quick_check，再完整读取压缩包校验。服务器只保留最近一次成功的整站备份及其校验文件。新包通过归档检查和 SHA-256 复核、写入磁盘后，脚本自动删除上一份。生成或校验失败时，上一份仍可恢复。备份期间会临时同时占用旧包、新包和工作目录的空间。

异机保存时，把下面的文件名换成命令实际输出的名称，在自己的私有目录执行。

```sh
umask 077
archive=issane-实际时间戳.tar.gz
for file in "$archive" "$archive.sha256"; do
  ssh -o IdentitiesOnly=yes -i ~/.ssh/id_rsa ubuntu@issane.cn "sudo cat /var/backups/issane/$file" > "$file.part" && mv "$file.part" "$file" || exit 1
done
shasum -a 256 -c "$archive.sha256"
```

## 换机顺序

1. 日常备份可在线执行，各 SQLite 库分别取得一致快照。正式切换前安排停写窗口，暂停写入的服务和容器，再做最后一次备份。普通文件、QQ 私有格式与多库数据需要同一次停写才能保证同一时点。
2. 在新机准备对应架构、Ubuntu、Node、Nginx 及模块、Python 3、rsync，按原机 UID/GID 建好服务用户和组。仅在恢复容器时安装 Docker Compose 并参照原机准备容器镜像；归档清单中的镜像 ID 可用于比对，镜像二进制另行迁移或拉取。SSH 登录密钥由管理员在新机配置。
3. 校验 SHA-256。在私有空目录用 `sudo tar --numeric-owner -xzpf "$archive" -C "$staging"` 展开；查看顶层 `issane-manifest.json` 的路径和版本。确认新机目标为空或有独立回滚点后，以 root 按原路径和属主恢复，保留符号链接。替换既有 SQLite 库时将旧库及旧 WAL/SHM 一并移到回滚目录。
4. 在新机检查三个 `current` 链接、Nginx 内容别名、证书及文件权限，执行 `nginx -t`、`systemctl daemon-reload`，启用并启动表中服务。若恢复骰子，运行 Compose 前先关闭旧机的同一 QQ 实例。
5. 使用新机地址配合域名测试登录、读取服务器书籍、显示上传图、模组评价、周报和骰子回复。核对无误后切换 DNS 与腾讯云访问规则，保留旧机和异机备份直至验收结束。

脚本更新后以 root 安装仓内 `scripts/issane-backup` 至 `/usr/local/sbin/issane-backup`，属主 root、权限 0755。只有根用户可以执行实际备份。

### 剧情·文游

渡轮的分幕配置保存在网关当前版本的 `data/story/ferry-clock.campaign.json`，与 `catalog.json` 一并继承。新局的阶段、证物、条件和场景随 `story_runs.turns` 保存。迁移时使用同一份快照恢复脚本与账号库，核对清单 `storyFiles` 与 `storyCounts`，避免已开局的存档缺少匹配版本。首次启用要单独放入这个私有文件，详见[文游说明](../apps/story-house.md)。剧本版本随新局首回合保存，私有目录中原稿也需保留。公开配图随前端 `apps/story-house/cg/` 发布。画册从本局回合推导，音效偏好只在本地浏览器保存。

账号库 `shared/workbench/accounts/accounts.sqlite` 中，`story_runs` 逐局保存账号、剧本 ID（`story`）、独立游戏 ID（`runId`）、局号、版本及回合正文。浏览剧本架不会建档。新开一局会新增记录，原局可以继续游玩。首次升级会在事务内从旧表 `story_games` 和 `story_archives` 导入既有记录。网关由 `src/story/stories.ts` 加载私有目录和分幕配置。新评分随回合保存当时的维度名称。以上数据均随账号库在线快照备份。新回合保存操作时间、行动、正文、选项、评分变化与依据。旧回合补评保留原文与已有分数，标注「历史补评」，没有时间戳的回合不补造时间。由账号中心进入自己的记录，管理员可查看全部记录。部署老库时在网关目录执行 `node --env-file=/home/ubuntu/trpg-ai-gateway.env scripts/backfill-story-ratings.mjs /var/www/trpg-ai-gateway/shared/workbench/accounts/accounts.sqlite`，可重复执行。

### 管理员日志

Gateway 在 `shared/analytics/audit.sqlite` 保存访问事件、AI 请求及模型调用元数据。同一账号的同一局剧本共享会话，重开后另记。管理员从账号中心的「私人工作 → 访问与操作统计」查看按天统计，点击柱子后可分页查看当日明细或整局文游记录；时间以北京时间显示。首次启用导入仍保留的 `events.jsonl` 事件，旧客户端时间单独标记。历史文游存档没有请求时间和 IP。整站备份在线快照包含审计库，换机时与账号库一并恢复。

### 血染·多邻国

每个附件整理为一个试卷 JSON，由管理员在试卷册导入。试卷正文、未交草稿、已交答卷和逐题批注都在 `shared/workbench/accounts/accounts.sqlite`，表为 `quiz_papers`、`quiz_runs`、`quiz_reviews`、`quiz_marks`，随账号库一起备份和恢复。备份清单的 `quizCounts` 记录快照中各表的行数，供恢复后核对。试卷正文只通过登录接口读取。

## 视频·创作

- 管理员地图配乐的初始稿为 `/var/www/trpg-ai-gateway/shared/workbench/video-presets/lotm-map-music.json`，由私有制作仓的 `projects/map-script-board/tools/lotm_site.py` 生成。文件属服务账号、权限 0600，随 workbench 备份，不进入静态资源。个人改动连同所选音频片段写入账号库 `video_map_music`，按账号和版本校验，未保存时读取初始稿。恢复后核对 videoFiles 与 videoCounts.video_map_music，再登录验证曲名、缺曲数及试听。
- 分镜编辑的稿件单独保存在 `shared/workbench/accounts/accounts.sqlite` 的 `video_storyboards` 表，包含稿件 ID、名称、帧率、镜头、字幕、图片文件名、当前版本和更新时间。目录和正文均仅管理员可读写。恢复后核对备份清单的 `videoCounts.video_storyboards` 并登录查看一份稿件。请另存本机图片目录，恢复后按文件名关联。不要把分镜稿放进 video-presets 或公开静态目录。
- 登录可读的初始配置、故事和压缩音轨在 `/var/www/trpg-ai-gateway/shared/workbench/video-presets/`，含 `defaults.json` 和 8 个 MP3。文件通过登录网关提供。部署代码时保留此目录，勿复制到主站或公开 Git。
- 仅 KP 可更新的配置、内含脚本和锁版快照保存在 `shared/workbench/accounts/accounts.sqlite` 的 `video_configs`，每种形式的默认配置在 `video_defaults`。快照记录锁版账号、时间、参数和内容及成片摘要。新机器要同时恢复账号库和完整初始素材目录。备份清单的 `videoCounts` 与 `videoFiles` 可用于核对。
- K 线脚本的封面和自选贴纸以内嵌图片保存在原有配置 JSON 中，内置贴纸按编号引用，随工作室静态资源恢复。迁移时需保留支持对应编号的前端版本。每个脚本仅保存一张封面原图。五种尺寸的 PNG 和 ZIP 由浏览器导出，不纳入服务器备份。
- 开场梗图、名场面的静图或 36 帧拼图、可选插曲均内嵌在同一份 video_configs 配置里，沿用账号库备份。原 MOV、MP4 或 WebM 不上传，换机重剪时另留原件。
- 脚本画幅与分类保存在现有配置中。同人小剧场的原视频、头像和标注 JSON 只存于本机。每个账号的本地草稿、导入文件、生成记录、编码组件和下载的 MP4 不进入服务器备份。清除站点数据或换电脑前请在「管理视频配置」导出 JSON，自行保留成片。
