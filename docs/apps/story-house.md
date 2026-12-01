# 剧情·文游的模型配置

玩家登录后打开剧本，在行动区的「续写作者」选择本回合的模型。下一次成功保存会记住选择。已有剧情随存档传给所选服务；所有结局交给 DeepSeek。只有管理员在服务器上配置密钥。

1. 保留现有 DeepSeek 网关配置。生产环境使用 `DEEPSEEK_API_KEY`、`AI_API_KEY_ENV=DEEPSEEK_API_KEY`、`AI_BASE_URL=https://api.deepseek.com` 和 `AI_MODEL=deepseek-v4-flash`。这组值还用于站内其他 AI 功能。
2. 在 xAI Console 和 OpenAI Platform 各创建有对应模型权限的 API key。在服务器执行 `sudoedit /home/ubuntu/trpg-ai-gateway.env`，按需要添加以下条目，值替换为真实密钥。模型名可改为对应账号有权限且支持 Responses API 结构化输出的型号。

   ```dotenv
   XAI_API_KEY=<xAI API key>
   STORY_GROK_MODEL=grok-4.7
   OPENAI_API_KEY=<OpenAI 项目 API key>
   STORY_CODEX_MODEL=gpt-6.2-sol
   ```

3. 执行 `sudo systemctl restart trpg-ai-gateway`，然后用 `curl -fsS http://127.0.0.1:3001/health` 验证服务。刷新剧本页后，相应作者即可选择。每家各提交一次行动以验证密钥、模型权限和额度。之后玩家可在同一本剧中逐回合切换，无需重启。
4. 撤下某家可移除其可选密钥并重启。模型请求失败时保留原存档，玩家可以重试或切换。密钥只放在服务器环境文件中，保持现有私有权限。

[OpenAI 快速开始](https://developers.openai.com/api/docs/quickstart) · [Codex 模型](https://developers.openai.com/api/docs/models/gpt-6.2-sol) · [xAI 结构化输出](https://docs.x.ai/developers/model-capabilities/text/structured-outputs)
