# Raycast Store DeepSeek 扩展对比

调研日期：2026-12-09。仅静态阅读商店、官方文档及源代码；未安装、运行扩展或发送模型请求。

> 历史基线：下方的比较描述扩展初版，后续功能已按用户要求扩展。最新实现参见 [README](../README.md) 与 [实现及优化记录](implementation-review.md)。

## 商店里的 DeepSeek 是哪个？

- 对应的专用扩展是 **[Deepseek Quick Actions（DeepSeeker）](https://www.raycast.com/ViGeng/deepseeker)**，作者 Wei GENG（`ViGeng`），macOS，MIT。其 [Raycast 官方扩展仓库目录](https://github.com/raycast/extensions/tree/main/extensions/deepseeker) 名为 `extensions/deepseeker`；[manifest][manifest] 明确记录 `name: deepseeker`、`title: Deepseek Quick Actions`。DeepSeek 自家的[集成目录](https://github.com/deepseek-ai/awesome-deepseek-integration/blob/main/docs/raycast/README.md) 也指向同一个商店地址，但它不是 DeepSeek 官方开发的扩展。
- 核对 `raycast/extensions` 当前 main 的 `extensions` Git tree，目录名匹配 DeepSeek 的仅有 `deepseeker`。本次未找到另一款标题恰为 “DeepSeek” 的专用扩展；这不排除其他通用 AI 客户端支持 DeepSeek。以下上游源码链接固定在商店链接对应的 [8d846393 版本（2026-11-16）](https://github.com/raycast/extensions/tree/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker)，也是该目录当时最新提交。
- 上游定位是选中文本的**单次快捷处理**，本项目定位是**原生多轮聊天**。不应单纯比较命令数量或把快捷处理历史当作可续聊的会话。

## 功能对照（以代码为准）

| 能力       | 商店扩展 DeepSeeker                                                                                                                                                                                                                                                                                  | 本项目 DeepSeek Chat                                                                                                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 入口与输入 | 12 个命令：Summarize、Rephrase、Translate、Fix Writing、Why?、What?、Ask LLM、Ask on Selected、Custom Action A/B、Execute Selected Prompt、History。Ask LLM 支持启动参数与搜索栏 fallback；其余文本处理调用 `getSelectedText()`。[manifest][manifest]、[ask][ask]、[ask_on][askon]、[common][common] | 只有 Chat with AI，顶部输入框和多行表单；无选中文字入口、启动参数及快捷处理命令。[package.json](../package.json#L16-L24)、[chat.tsx](../src/chat.tsx#L37-L74)                                                                                             |
| 文本处理   | 各命令可配置自己的 prompt 与模型；翻译根据两种首选语言生成双向翻译提示，可选单词词典模式（由 LLM 输出，并非独立词典）。[manifest][manifest]、[translate][translate]                                                                                                                                  | 全局可选 System Prompt；可手动要求模型翻译/润色，但无专门模板或命令偏好。[package.json](../package.json#L25-L56)                                                                                                                                          |
| 对话与推理 | `ResultView` 每次只发送 system、user 两条消息；历史不会作为上下文；流式视图只累加 `delta.content`。支持选择推理模型不等于显示推理过程。[common][common]                                                                                                                                              | 连续追问、左侧问答导航、Markdown 详情、分开显示 `reasoning_content`/`reasoning`，仅已完成问答进入下轮上下文。[chat.tsx](../src/chat.tsx#L91-L151)、[conversation.ts](../src/lib/conversation.ts#L12-L60)、[chat-api.ts](../src/lib/chat-api.ts#L137-L168) |
| 结果操作   | 复制、粘贴到原应用、重新生成、尝试以 GPT-4o/Flash/V4 Pro 重试；另有 no-view Execute，将选中内容直接当 prompt，**非流式**请求后自动粘贴替换。[common][common]、[execute][execute]                                                                                                                     | 复制单条/完整对话、全宽详情、停止生成、重试失败或中断的最后一条、新建对话；无直接粘贴、成功答案重新生成或临时换模型。[chat.tsx](../src/chat.tsx#L154-L257)                                                                                                |
| 历史       | Raycast `Cache` 存最近 100 次成功的快捷处理，含提示、选中文字、回复、模型、估算用量与时间；History 列表提供搜索、详情、复制、粘贴。未实现恢复为多轮对话、删除或清空；Execute 未调用该历史写入逻辑。[common][common]、[history][history]、[execute][execute]                                          | 活跃对话仅在内存，关闭命令/开启新对话后不保留；不会自动截断超长上下文。[chat.tsx](../src/chat.tsx#L76-L89)、[README](../README.md#L61)                                                                                                                    |
| API/模型   | OpenAI SDK、可选自定义 base URL、自定义模型名、全局模型下拉和逐命令覆盖；全局列表含 DeepSeek/OpenAI/Gemini，命令覆盖列表较窄；API key 必填。[api][api]、[manifest][manifest]                                                                                                                         | 自由填写任意模型 ID，支持 base URL 或完整 `/chat/completions`，API key 可空（适合无鉴权本地服务）、可选 system prompt；单组配置。[package.json](../package.json#L25-L56)、[chat-api.ts](../src/lib/chat-api.ts#L27-L44)、[README](../README.md#L28-L44)   |
| 用量与费用 | 展示本次及累计 tokens/估算费用、自定义输入输出价格、生成完成耗时 toast。用 GPT-3 encoder 本地估算，非 API 实际 usage；输入计数还遗漏 `userInput` 标签/内容，当前 DeepSeek 模型价格不在默认表内（无自定义价格显示 Unavailable）。[common][common]、[util][util]                                       | 无用量、费用或耗时元数据；不读取响应 `usage`。[chat-api.ts](../src/lib/chat-api.ts#L15-L25)、[chat.tsx](../src/chat.tsx#L259-L307)                                                                                                                        |
| 流式可靠性 | SDK 流式请求；视图逐块更新且只显式处理 `finish_reason === "stop"`，无用户取消操作或卸载时 abort。README 提及渲染闪烁。换模型重试函数 `setModel` 后立即调用 `getResult`，有读取旧 state 的风险，不能仅凭按钮断言换模成功。[common][common]、[README][upreadme]                                        | 原生 fetch + SSE 缓冲解析 UTF-8/分块/CRLF；支持取消、卸载 abort、错误/输出长度上限/提前断流反馈、约 40ms 节流；拒绝 HTTP 重定向及 URL 内嵌凭据。[chat-api.ts](../src/lib/chat-api.ts#L27-L168)、[chat.tsx](../src/chat.tsx#L84-L151)                      |

补充区别：上游 README 声明每个动作可自定义快捷键，这是独立 Raycast 命令的使用方式，不意味着有内部快捷键编辑器；README 也明确提醒不能依赖历史保存重要数据，并列出 GitHub Models 流式问题（均为作者陈述，未运行验证）。源代码还含 SideNotes AppleScript 导出：结果视图受未在 manifest 声明的 `sidenote` 偏好控制，历史详情则直接提供此操作，不能视为所有用户都可用的完整笔记集成。[README][upreadme]、[manifest][manifest]、[common][common]、[history][history]、[util][util]。上游会 `console.log` 拼接的用户输入/选中文字，也会将它们写入缓存；本项目所查代码无这些记录行为，应保留这一隐私优势。

## 优先补齐建议

1. **P0：修正官方 DeepSeek 默认模型。** 当前 [manifest](../package.json#L42-L48) 与 [README](../README.md#L35-L42) 仍使用 `deepseek-chat`；DeepSeek [官方停用公告](https://api-docs.deepseek.com/zh-cn/news/news260424/) 指明 `deepseek-chat`/`deepseek-reasoner` 于 2026-07-24 停用，[现行模型文档](https://api-docs.deepseek.com/quick_start/pricing/) 列 `deepseek-flash`、`deepseek-v4-pro`。上游 [CHANGELOG][changelog] 与 [api][api] 已针对官方 endpoint 迁移旧 ID；建议默认 `deepseek-flash`、提示或迁移官方 endpoint 的旧设置，不要改写兼容代理上的自定义 ID。若要保持非思考行为，依据[官方请求参数](https://api-docs.deepseek.com/api/create-chat-completion/) 为官方 DeepSeek 单独提供 thinking 选项；不把 DeepSeek 专属参数强加给其他服务。
2. **P1：持久及可恢复的会话历史。** 保留真正多轮会话，提供历史列表、搜索、恢复、删除/清空、可选关闭保存，并给长上下文提供提醒/截断策略。不要照搬上游仅 100 条快捷处理缓存。[common][common]、[history][history]、[本地 README](../README.md#L61)。
3. **P1：选中文字提问 + 粘贴结果 + 快速启动输入。** 最贴合 Raycast 跨应用场景；将选中文字作为显式输入并进入现有聊天界面，提供用户主动 Paste Response 操作，优先支持 Ask 的 query 参数、fallback；复用现有 SSE/上下文逻辑，不默认自动替换原文。[ask][ask]、[ask_on][askon]、[common][common]。
4. **P1：重新生成与快速切换模型。** 允许重试成功的最后一轮，模型覆盖从选择动作直接传给请求，避免静态状态读取；将 endpoint、模型、凭据绑定为配置（换服务时不能将旧 key 发送至新地址），保存自定义模型自由度。[common][common]、[api][api]。
5. **P2：快捷模板与用量指标。** 增加摘要、翻译、润色、修正、自定义 prompt 等快捷入口，支持逐动作提示词；用后端实际报告的 `usage`（参考 [DeepSeek API](https://api-docs.deepseek.com/api/create-chat-completion/)）显示输入/输出 token、耗时，对不支持 usage 的兼容服务标注未知或估算，价格可配置，避免误报账单。[manifest][manifest]、[util][util]。
6. **P3：无界面自动替换、SideNotes 等外部集成。** 有明确需求再加入；优先预览或确认替换，避免额外依赖与意外覆盖选中文本。[execute][execute]、[util][util]。

结论：先修正官方模型默认配置，再补会话历史和选中文字/粘贴工作流，而非复制全部 12 个单次命令。保留本项目已有的多轮上下文、推理展示、停止生成、稳健的流式解析、自定义兼容服务和不默认持久化内容的能力。

[manifest]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/package.json
[upreadme]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/README.md
[changelog]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/CHANGELOG.md
[api]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/api.ts
[common]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/common.tsx
[history]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/history.tsx
[util]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/util.ts
[ask]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/ask.tsx
[askon]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/ask_on.tsx
[translate]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/translate.tsx
[execute]: https://github.com/raycast/extensions/blob/8d846393b506d23c5d9ebae29bb35e3dc7653829/extensions/deepseeker/src/execute.tsx
