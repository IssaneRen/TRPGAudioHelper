# 旧地图台本迁入工作室

在地图编辑页选择「导入脚本」，打开离线台本导出的整本 `board-data.json` 或单支地图 `story.json`。查看提示后确认，会打开独立配置，原已保存的配置和锁版不变。检查预览后再保存到浏览器。旧工具的自定义音乐和参考图相对路径需另行选择。1921 的冲击与含 tear 的 1925 地图会转换为[公共特效](effects.md)，保留原拍点，使用工作室配乐叠加本机合成音效。显式区域 fx 优先。未评分的区域会提示跳过，不以零分代替。保留原台本以便继续补分。

命令行和网页共用 `src/map-import.js`。在工作室包目录运行以下命令，输入和输出都留在本机，使用新文件名防止覆盖。

```sh
node tools/map-convert.mjs board-data.json studio-map.json --skip-unscored
node tools/map-convert.mjs board-data.json selected.json --id lotm1-tingen --single --skip-unscored
node tools/map-convert.mjs story.json world.json --geo 1925
node --test tools/map-import.test.mjs
```

CLI 默认输出整份设置，在配置管理中导入。只导出单脚本用 `--single`，这时目标配置决定 BPM、图标与音乐。多脚本 BPM 不同时，按 ID 分别转换成独立配置。旧地图没有分项出处时请另行核对来源。原 `import-presets.mjs` 仍用于根据专用原著索引和母带准备初始素材，日常导入无需运行。
