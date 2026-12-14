# 视频脚本技能接入记录

新增 `skills/video-book-script` 并关闭自动调用。每次只处理用户指定的单本原文，逐段核对出处，导出一份脚本和核对表。网页不触发模型阅读。导入前使用 `apps/video-studio/tools/check-script.mjs` 检查字段、出处及按 BPM 推算的时长。已用四份 K 线和三份地图脚本验证。
