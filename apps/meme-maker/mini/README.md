# 梗图制作器by白羽朱樱

小红书图像创作工具。进入本目录执行 `npm ci && npm run build && npm test && node brand.mjs`。上传 `out/meme-maker.zip`，图标和封面分别使用 `out/icon.png` 和 `out/cover.png`。平台选择免费、赞赏、相册照片与视频。若关闭赞赏，用 `node build.mjs` 重新打包。

素材来自上层的 library.zip，按索引选前 149 张及所有模板所需图片。来源记录见 ../sources.json。只保留当前编辑和 12 步撤销，用户图片在内存解码缩小，不写入素材包或存储。仅用户主动点发笔记后，将合成图交给小红书编辑页。

官方底栏使用 [0.0.3 的浅色组件与 SVG](https://github.com/red-minitool/minitool-public-skill/tree/main/src/minitool-official-publish-bar)，内容区由 flex 布局避让，底部留安全区。选图版本低于 9.59 或无接口时用文件选择。保存走 saveImageToPhotosAlbum，成功后仅在启用赞赏且支持 9.53.3 以上的客户端提供主动赞赏入口。关注走小工具右上角更多。没有站外地址或远程开关。

2026-12-18 使用官方 minitool-zip-builder 1.11.1 的 audit_artifact.mjs 分别检查 out/package 和 ZIP，另执行 unzip -tq。检查平台预览、相册授权、拒绝、弱网、折叠面板、返回、模板切换与保存结果。接口模拟测试不能替代 Android 和 iOS 真机。

## 首次提交

2026-12-18 在白羽朱樱账号提交 V1.0.0，AppID `6b24fa9b3d72ae001524c1c2`，提交后显示审核中。6 种版式，18 个模板，174 张素材。安装包 198 个文件，SHA-256 `9ffa76856b1b9bedd56f766e157f925cdb81c86def673de0b640d7c707232ca2`。创服实际部署上限为 200 个文件。创服模拟器验证了首屏、克莱恩模板、配文、收起面板和保存成功后的关注与赞赏入口。未在真机验证，未发笔记或实际付款。

## 换图标重新提审

2026-12-18 撤回 V1.0.0，换用白羽朱樱手持「梗」字纸的 Q 版图标，工具内同步更新头像。V1.0.1 已重新提交，创作服务平台回显「已提交审核」「审核中」。保留免费、赞赏，仅申请相册照片与视频权限。安装包 199 个文件，SHA-256 `11654070763dadc2dbd79eaf19443e2938e6edb07dbd3a6dfe88c74b445772e6`。

## 本地双页宣传图

在 macOS 安装 Swift、FFmpeg 并完成 npm ci 后，运行 `node live.mjs 第一页.png 第二页.png 新输出目录`。两张图按原比例居中，推荐使用 3:4 竖版海报。生成 3 秒、1080 × 1440 的 preview.mp4、cover.png 和 Live.pvt，使用 PHLivePhoto 从本地文件验证配对后压缩为 LivePhoto.zip。不写入系统照片库。导出脚本不随小工具发布。
