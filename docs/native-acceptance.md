# Raycast 真机验收

验收日期：2026-12-09。本报告记录原始功能验收基线；后续轻量化界面与补充回归见[新版对话窗口设计](chat-design.md)。

## 待验证的快问入口

- [ ] 用全局快捷键唤起 `Chat with AI` 后，直接键入问题，确认文字进入 `Question` 输入框，按回车即可发送。
- [ ] 在 Raycast 搜索中选中 `Chat with AI`，首次按回车后直接键入问题，确认文字进入 `Question` 输入框，再按回车即可发送。

## 环境与范围

- macOS 原生 Raycast 2.15.1.0，`@raycast/api` 2.15.1。
- 基线：`fcad826`，另含本次验收发现的列表选择修复。
- 使用 `ray develop` 加载九个真实命令；使用独立 QA 扩展名称、localhost OpenAI-compatible SSE fixture、两个模型配置和一个临时 AppKit 文本编辑器进行实际 GUI 操作。
- 通过 macOS Accessibility 和键盘事件读取、操作原生界面，通过 HTTP fixture 日志及临时编辑器文本验证副作用。未使用真实 API Key 或真实用户选区；没有向外部模型发送消息。

## 实测结果

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 九个命令加载 | 通过 | 正常编译，原生命令可执行 |
| 首次聊天、启动参数、流式输出、推理展示 | 通过 | `QA_ALPHA`、`ORBIT-42`，生成过程中显示 Stop Response |
| 多轮对话与多行表单 | 通过 | `QA_CONTEXT: ORBIT-42 remembered from previous turn.`；请求包含上一轮 user/assistant |
| 停止生成 | 通过 | HTTP 请求取消；保留部分回答，不将停止的回答加入后续上下文 |
| 模型配置保存与切换 | 通过 | 两个独立 endpoint、匿名请求及假 Bearer key；切换跨 endpoint 时显示确认 |
| 跨 endpoint 多轮追问 | 通过 | 请求 22 使用 fixture-b，认证正确，包含三条 user 消息及两条之前成功的 assistant 消息 |
| 重新生成 | 通过 | 保留模板指令，使用切换后的模型重新执行 |
| 自定义模板管理与指定模型 | 通过 | 保存并重新打开 QA Custom Template；实际请求使用该模板指定的 fixture-b |
| Ask Selected Text | 通过 | 原生选区捕获、上下文及对应回答 |
| Summarize / Translate / Rewrite / Fix Writing | 通过 | 四个命令分别获得对应 fixture 输出 |
| Paste Response | 通过 | 实际粘贴到临时 NSTextView，内容为 `QA_SUMMARY: Orion launch is on Tuesday.` |
| 自动替换选区 | 通过 | 确认后实际替换为 `QA_FIXED: The Orion launch is on Tuesday.` |
| 取消替换确认 | 通过 | 退出确认，无请求，无文本修改 |
| 生成中取消自动替换 | 通过 | 请求 23 中断，原编辑器内容未变 |
| Session Usage | 通过 | 2 次请求、82 tokens（48 input / 34 output）、估算 $0.000116，1/2 次有价格 |
| 查看之前回答与 Full Response | 通过 | 选择首轮回答，打开独立详情，显示正确内容 |
| New Chat | 通过 | 会话清空，保留当前模型配置 |
| 生成结束后的详情选中状态 | 修复后通过 | 请求 20 完成后显示第二轮；请求 21 停止后显示最新部分回答 |

HTTP fixture 共记录 23 次请求：18 次正常结束、4 次主动中止、1 次认证被拒绝。被拒绝的请求由测试驱动未真正填入安全密码框导致；改用真实键盘输入后保存成功，认证请求 8 和 22 均通过。

## 实机发现的问题和修复

在多轮对话中，Raycast 在搜索输入和列表状态更新时可能将选择重置至第一行，导致完成或停止生成后详情显示旧回复。将 `ChatView` 的展示列表改为最新消息在前；只反转展示副本，不修改 `ChatSession` 或传输层的时间顺序。修复后重新验证新回答自动聚焦、停止时保留最新部分回答、手动查看之前回答、跨 endpoint 追问和 New Chat。

## 自动化回归

最终执行 `npm run typecheck`、`npm run lint`、`npm test`、`npm run build`，全部通过。31 个测试全部通过；九个入口均成功构建。

## 验收限制

- 真实模型服务的可用性、真实密钥、供应商行为及计费没有在本次验收中验证。
- 原选区改变时拒绝替换已补充原生验收（见下文）；应用切换、校验时取消等其他竞争条件由 selection 单元测试覆盖，未全部在原生 UI 中重现。
- 初次验收时仅有 Accessibility 权限，后续屏幕录制授权已生效，补齐了实际窗口截图。
- 验收完成后停止测试服务、开发 watcher 和临时编辑器；独立 QA 扩展的配置与临时文件未删除，以免影响现有 Raycast 配置。正式扩展无需使用 QA endpoint。

复验可通过独立测试扩展清单与本地 SSE fixture 重复上述场景；本次临时工具保留在 `/tmp/raycast-acceptance.k1fKNX`，并非发布产物。

## 屏幕录制授权后的补充真机验收

用户解锁屏幕后，在同一份已修复的 QA 扩展上重新运行所有九个命令。逐张检查以下 19 张真实窗口截图；仅捕获 Raycast 或临时编辑器窗口，未捕获完整桌面。回归期间 HTTP fixture 记录 13 次请求（12 次正常完成、1 次主动取消），全部通过合成输入和认证检查。

| 场景 | 截图 |
| --- | --- |
| 首轮问答 | [01](native-acceptance-images/01-first-answer.png) |
| 多轮上下文与最新回答聚焦 | [02](native-acceptance-images/02-multi-turn.png) |
| 正在流式生成 | [03](native-acceptance-images/03-streaming.png) |
| 停止后保留部分回答 | [04](native-acceptance-images/04-stopped.png) |
| 模型选择 | [05](native-acceptance-images/05-model-picker.png) |
| 跨 Endpoint 确认 | [06](native-acceptance-images/06-endpoint-confirmation.png) |
| 切换后追问 | [07](native-acceptance-images/07-switched-response.png) |
| 会话用量与费用 | [08](native-acceptance-images/08-session-usage.png) |
| 选区模板选择 | [09](native-acceptance-images/09-template-picker.png) |
| 自动替换确认 | [10](native-acceptance-images/10-replacement-confirmation.png) |
| 原生编辑器实际替换结果 | [11](native-acceptance-images/11-replaced-text.png) |
| 模型与模板设置 | [12](native-acceptance-images/12-settings.png) |
| Ask Selected Text | [13](native-acceptance-images/13-ask-selected.png) |
| Custom Action | [14](native-acceptance-images/14-custom-action.png) |
| 选区变化时拒绝替换 | [15](native-acceptance-images/15-changed-selection-refused.png) |
| 内置快捷命令 | [Summarize](native-acceptance-images/summarize.png) · [Translate](native-acceptance-images/translate.png) · [Rewrite](native-acceptance-images/rewrite.png) · [Fix Writing](native-acceptance-images/fix-writing.png) |

补充安全测试：在替换确认弹窗出现后，通过 Accessibility 将临时编辑器选区从完整 `QA_FIXED: The Orion launch is on Tuesday.` 缩短至 `QA_FIXED`，再确认生成。模型正常返回摘要，但原生界面明确报错 `The original app or selected text changed. No text was replaced.`，编辑器内容完全不变。该场景通过。

视觉检查：对话布局、最新行选中、生成/停止状态、中文显示、确认弹窗、设置列表及费用统计均可正常显示。长详情可继续滚动，底部内容受 Raycast 原生浮动操作栏渐变遮罩影响；独立完整回答和用量详情提供更多阅读空间。未发现阻断发布的新增 UI 缺陷。
