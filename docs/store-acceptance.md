# Agent Chat · Store 发布复核（2026-12-09）

发布 PR：[raycast/extensions#34698](https://github.com/raycast/extensions/pull/34698)。

## 自动审查修复

- 任何已发起请求的会话（即使首轮失败或停止）切换不同 endpoint 均要求显式确认，避免重试时未经确认发送保留的问题或选区。
- 自动替换只在最初明确确认的那次尝试中执行。重试或重新生成将显示未自动粘贴提示；不会继承原粘贴权限。失败且保留旧答案时保留原替换结果。
- 根视图使用 Raycast 的命令标题；推入的视图才设置导航标题。当前模型切换后若不同于最近请求，统计栏显示 Next model。
- 使用生成的 Preferences 和 Arguments 类型、官方 `usePromise` 与 `showFailureToast`。账户余额和设置加载不使用持久缓存；余额查询按凭据与刷新周期隔离并支持取消。
- Manifest 和表单补充输入示例，具有默认值的 API Endpoint/Model ID 不再标记为 required。商店简介符合动作优先要求；发布目录不包含独立仓库的测试与其他内部资料。

## 实际验收

- 正式 `agent-chat` 扩展通过 `ray develop` 构建加载；使用原生 Manage AI Settings 创建临时本地 profile，选择后发送英文问题和追问，服务收到完整上下文（29 + 53 = 82 tokens）。[实际正式版窗口](store-acceptance-images/native-agent-chat.png)。
- 在正式版中停止首轮长响应，尝试切换至不同 endpoint，确认对话框明确提示重试可能发送保存的问题和选区；取消切换，没有请求发往真实地址。[确认边界](store-acceptance-images/stopped-endpoint-confirmation.png)。
- 返回正式版设置删除临时 profile，列表显示 No Results；无真实 Key 或其他用户配置被读取或修改。
- 隔离 QA 版本验证官方余额查询、流式回答、会话累计、切换账户及手动刷新，采用本地重定向的测试 transport，生产代码无测试路径。
- 使用一次失败、下一次成功的 HTTP 503 fixture 测试 Replace Selected Text：重试后生成摘要，界面明确提示手动粘贴，临时编辑器原文保持不变。[替换重试](store-acceptance-images/native-replacement-retry.png)。
- 新商店截图：[`metadata/`](../metadata/)，统一实际窗口截图与背景，2000×1250 像素。所有示例用量、费用、余额、文本均为合成数据；未访问真实模型或余额 API。
- 52 项自动化测试、TypeScript、Lint 与九个命令构建全部通过。
