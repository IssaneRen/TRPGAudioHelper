# 个人网站维护

| 页面 | 用途 |
| --- | --- |
| `/` | 个人主页、精选工具、公开创作、注册入口。旧 `/profile` 返回首页 |
| `/apps/` | 阅读、互动故事、跑团资料和现场工具 |
| `/create` | 写作、共写、音乐、登录后的视频创作，以及画廊、作品集、跑团故事 |
| `/account` | 注册、登录和个人资料。私人入口仅在管理员账号页显示 |
| `/trpg` | 保留跑团主页与原有工具和文章地址 |

主页在 `src/pages/PersonalSite/`，公开目录在 `src/pages/AppsDirectory/`。不要在公开导航、目录或首页增加私人工作链接。仅发布前端代码和公开资源，Wiki、文章和附件由服务器内容服务提供。

社交栏读取线上 `/config/runtime.json` 的可选 `socials` 字段。平台键为 `bilibili`、`rednote` 和 `douyin`。每个平台可填写 `name` 和 `qr`，后者为 `/content-assets/social/` 下的公开图片地址，文件名用字母、数字、短横线或下划线，支持 png、jpg、webp。缺项时隐藏该平台。实际资料和图片不提交到仓库。

访问统计只使用预先定义的操作名称。独立应用通过 `scripts/build-apps.mjs` 引入 `scripts/app-usage.js`。新增按钮时同步更新统计面板的中文说明，不采集输入内容、文章标题或链接参数。
