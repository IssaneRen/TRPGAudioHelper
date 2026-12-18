# 个人网站维护

| 页面 | 用途 |
| --- | --- |
| `/` | 个人主页、精选工具、公开创作、注册入口。旧 `/profile` 返回首页 |
| `/apps/` | 阅读、互动故事、跑团资料和现场工具 |
| `/create` | 写作、共写、音乐、登录后的视频创作，以及画廊、作品集、跑团故事 |
| `/account` | 注册、登录和个人资料。私人入口仅在管理员账号页显示 |
| `/trpg` | 保留跑团主页与原有工具和文章地址 |

主页在 `src/pages/PersonalSite/`，公开目录在 `src/pages/AppsDirectory/`。不要在公开导航、目录或首页增加私人工作链接。仅发布前端代码和公开资源，Wiki、文章和附件由服务器内容服务提供。

总主页的应用按钮下方和跑团主页底部共用 [SocialCodes](../src/components/SocialCodes/)。本地预览使用 Git 忽略的 `public/content-assets/social/`，主站构建时会复制这个目录。生产环境由 Nginx 单独提供 [公开素材目录](ops/storage-and-migration.md)，发布时先放图片，再放 `accounts.json`。只发布代码不会更新线上素材。账号资料和图片不提交到 Git。

`accounts.json` 顶层按 `douyin`、`bilibili`、`rednote` 配置。每项的 `name` 是昵称，`account` 是字符串形式的平台 ID，`qr` 使用 `/content-assets/social/` 下的 png、jpg 或 webp，文件名限字母、数字、短横线与下划线。默认使用方形码图。仅 1125 × 1680 且码心在 (562.5, 600) 的抖音分享图使用 `"format": "douyin-poster"`，页面只展示码区，原图仍可公开下载。

缺少清单时兼容 `/config/runtime.json` 的 `socials`。未设置 ID 的旧配置显示昵称，跑团页保留 `profile.json` 中对应的文字联系方式。

访问统计只使用预先定义的操作名称。独立应用通过 `scripts/build-apps.mjs` 引入 `scripts/app-usage.js`。新增按钮时同步更新统计面板的中文说明，不采集输入内容、文章标题或链接参数。
