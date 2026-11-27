# AI 工作台

[正式入口](https://www.issane.cn/agent/)复用全站 KP 登录。生产端对匿名访问返回账号登录跳转，接口返回 401。普通账号访问返回 403。

对话支持私人书库、周报和 AI 用量入口。书库由网关按账号权限返回，工作台用已校验的书目 ID 生成《阅读·书》深链。未配置模型时，有明确书名的请求和快捷入口仍可使用。配置模型后，DeepSeek Harness 解析意图或进行普通对话。工作台只执行预设的站点动作，不将书库目录、正文或网站登录凭据发送给供应商。

## 对话记录

对话、回复、结果卡片和供应商返回的可见思考内容保存在管理员账号名下，关闭页面或换设备登录后可继续。旧版未持久化的对话没有历史数据可迁移。模型读取当前对话的最近消息，支持换模型。新版浏览器可以直接按 Enter 或 Cmd/Ctrl+Enter 发送，Shift+Enter 换行，中文输入法选词时保留回车确认。

## 供应商

页面支持 DeepSeek、OpenAI、Anthropic 的 API Key 和模型 ID。模型设置与用量按管理员账号隔离，数据按北京时间计算。近 14 天的趋势及本月 Token 预算使用经过本站工作台的调用。DeepSeek 卡片另查官方金额余额。保存后的密钥只从服务端读取，页面只显示配置状态。

部署前在相同服务器确认模型端点连通性。金额余额和用量接口分别处理失败。工作台保持原始密码输入为空，留空保存仅修改其他字段，勾选移除会删除密钥。

## 部署与恢复

- 源码：`ops/dsh-workbench/`。执行 `pnpm install --prod --frozen-lockfile` 安装锁定版本，`npm test` 检查工作台验证和站点动作。运行模型需 Node 24.9 以上，当前部署固定 Node 24.22.3。
- 在服务器将应用及依赖放到 `/opt/issane-agent/app/`，Node 可执行文件安装于 `/opt/issane-agent/node/bin/node`。应用由 `issane-agent.service` 管理，对外仅由 Nginx 转发 `/agent/`，服务本身监听 `127.0.0.1:3081`。
- 将 `issane-agent.conf` 放入 `/etc/nginx/snippets/`。站点 HTTPS 配置需包含 `include /etc/nginx/snippets/issane-agent*.conf;`，全量发布工作流保留该引用。修改后先运行 `nginx -t` 再 reload。
- `curl -fsS http://127.0.0.1:3081/health` 验证进程。公网匿名访问 `/agent/` 应跳到登录，`/agent/api/overview` 应返回 401。用 KP 登录后验证书库卡片和模型配置。
- 状态位于 `/var/lib/issane-agent/`，由 systemd 的动态用户管理。`conversations.sqlite` 保存对话，`accounts.v1.json` 保存模型配置和用量。全量备份保留应用、服务、状态真实目录和对应符号链接，并对 SQLite 生成一致性快照。恢复时保留目录权限。
- 回滚时将上一版应用覆盖回 `/opt/issane-agent/app/`，或移除 Nginx 正在加载的片段并停用 `issane-agent.service`。工作台数据保留在状态目录。
