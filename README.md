# Agent Chat for Raycast

一个面向 Raycast 2.x 的原生 AI 聊天及文本处理扩展。基于 OpenAI Chat Completions API，支持 DeepSeek、OpenAI、Ollama 和其他兼容服务。无需 Raycast AI 订阅，模型服务的计费由各自提供商负责。

## 本地安装

需要 macOS、Raycast 2.x、Node.js 22.22.2 或更新版本。

```bash
npm ci
npm run dev
```

Raycast 会加载扩展，并在代码修改时自动重新编译。在 Raycast 搜索 **Chat with AI**，打开 Extensions Preferences 配置默认模型。你也可以直接搜索 **Manage AI Settings** 来创建更多模型配置和 Prompt 模板。

从旧版 DeepSeek Chat 升级时，扩展 ID 已改为 `agent-chat`。Raycast 会将其视为新的扩展；请重新配置模型和快捷键。旧版的配置不会被自动删除。

## 模型配置

默认模型由 Raycast Settings → Extensions → Agent Chat 管理：

| 参数                                | 说明                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| API Endpoint                        | OpenAI 兼容 API 的 base URL，或完整的 `/chat/completions` URL                  |
| API Key                             | Bearer token；本地无鉴权服务可留空，使用 Raycast 密码输入类型                  |
| Model ID                            | 服务端实际接受的模型 ID，默认 `deepseek-flash`                                 |
| System Prompt                       | 可选系统提示词                                                                 |
| Translation Language                | 翻译目标语言，默认 English                                                     |
| Temperature / Top P                 | 可选采样参数，留空使用服务端默认值                                             |
| Max Tokens / Max Completion Tokens  | 可选输出限制，根据提供商选其中一个，不可同时填写                               |
| Frequency / Presence Penalty        | 可选频率与出现惩罚                                                             |
| DeepSeek Thinking                   | 启用、禁用或采用提供商默认思考模式；仅对 DeepSeek 官方 endpoint 发送该专用字段 |
| Token Usage                         | 请求服务端返回实际 token 用量；默认开启，不兼容 `stream_options` 的服务可关闭  |
| Input / Cached Input / Output Price | 可选 USD / 每百万 token 的价格，用于费用估算                                   |

配置示例（模型名称以服务端支持的为准）：

| 服务           | API Endpoint                     | Model ID          |
| -------------- | -------------------------------- | ----------------- |
| DeepSeek       | `https://api.deepseek.com/v1`    | `deepseek-flash`  |
| DeepSeek Pro   | `https://api.deepseek.com/v1`    | `deepseek-v4-pro` |
| OpenAI         | `https://api.openai.com/v1`      | 你的模型 ID       |
| Ollama（本地） | `http://localhost:11434/v1`      | 已下载的模型名称  |
| 自定义代理     | `https://your-server.example/v1` | 代理支持的模型 ID |

DeepSeek 官方 endpoint 上的旧 `deepseek-chat` / `deepseek-reasoner` 配置会自动映射为 `deepseek-flash`，并在未显式配置思考模式时保留旧模型的非思考/思考意图；自定义代理上的同名模型不会被改写。参考 [DeepSeek 官方公告](https://api-docs.deepseek.com/zh-cn/news/news260424/)。

### 多模型配置

1. 搜索 **Manage AI Settings**。
2. 选择 **Add Model Profile**，选用 DeepSeek、OpenAI、Ollama 本地预设，或自定义兼容服务。输入 API Key（若需要），移至 **Provider Models** 时自动向当前服务的 `/models` 获取列表，选取可用于聊天的模型。列表不可用时仍可手填 **Model ID**。设置参数和价格后保存。
3. 在聊天窗口按 `⌘⇧M` 或选择 **Switch Model**，选中任意已保存配置。
4. 已保存配置可以编辑或删除；如果有 Prompt 模板引用它，需先修改模板的模型配置。

**测试模型连接**：在模型配置上按 `⌘K` 选择 **Test Model Connection**；新增或编辑配置时也能用当前表单测试，不必先保存。确认后只向目标服务发送一条固定短消息，不发送聊天记录、选区或自定义系统提示。测试按当前模型参数验证流式回答，可能产生少量服务商费用，不计入聊天会话统计。

**按场景指定模型**：在 **Manage AI Settings → Command Defaults** 中，分别为 Chat with AI、Ask Selected Text、Summarize 等八个命令选择模型并保存。显式指定的模型优先；选 **Automatic** 时沿用模板的模型，模板未指定则使用扩展默认模型。会话中临时切换模型不会改写这些设置。

每个配置独立绑定 endpoint 与凭据。编辑配置的 endpoint 时，旧 Key 不会被自动带到新地址；若默认 Preferences 的 endpoint 改变但 Key 未修改，则要求确认后才能发送。只要会话已有请求记录（包括首轮失败或停止），切换到不同 endpoint 都会提示保留的问题、选区及上下文可能被发送给新服务。远程 API 请使用可信 HTTPS 地址。

## 聊天与操作

- 在 Raycast 搜索 **Chat with AI**，先在原生必填 **Question** 参数栏填写问题，按 Enter 发送并打开对话。也可以为该命令分配全局快捷键。
- 默认阅读区只显示当前一轮：上方是问题，下方实时渲染 Markdown 回答。模型推理期间仅显示 Thinking… 状态，不展示推理内容。
- 回答完成后按 Enter 打开追问输入页，再按 Enter 发送。发送后直接看到新一轮，不必滚过旧消息。要回看历史，在 `⌘K` 中选择 **View Full Conversation**，即可按时间顺序阅读整段对话。
- 右侧原生信息栏集中显示最近请求的模型、输入/输出/总 token、预估费用、当前账户余额和会话累计统计，不再使用左侧轮次列表。各轮原文、缓存命中和其他详细信息仍可通过 Actions 查看。

| 操作 | 快捷键 / 说明 |
| --- | --- |
| Send Message | 输入页内 Enter |
| Ask Follow-Up | 聊天回答完成后 Enter |
| Write Multiline Message | `⌘⇧E`，多行输入后 `⌘↵` 发送 |
| Stop Response | 生成期间 Enter，保留已显示的部分回复 |
| Hide Raycast While Generating | 生成时按 `⌃⇧H` 暂时收起窗口，成功或失败会显示不含正文的状态提醒；再次唤起 Raycast 可回到原会话。不是独立后台任务；退出命令仍会停止生成。自动替换原文时不提供此操作。 |
| Copy Response | `⌘⌥C` 复制最新回答；首次文本处理结果也可直接按 Enter 复制 |
| Regenerate Response / Retry Last Message | `⌘R` 重试最新一轮；最新失败或停止的请求也可直接按 Enter 重试 |
| Retry with Another Model | 有其他模型配置时，在 `⌘K` 中选择，选中模型即重试最新一轮。跨 endpoint 需确认；只切换本次会话，不修改命令默认配置。 |
| Switch Model | `⌘⇧M` |
| New Chat | `⌘N`，保留模型，清空对话、工作流指令、选区和统计 |
| View Full Conversation | 有多轮问答时，按时间顺序查看完整 Markdown 会话 |
| View Latest Response | `⌘⇧L` 单独查看最新回答 |
| Browse Messages | 按需搜索本次会话中的任意一轮，复制或查看详情 |
| View Original Message | 查看完整问题与选区 |
| View Request Details / View Session Usage | 查看单次请求或全会话统计 |
| Refresh Account Balance | 手动刷新当前 DeepSeek 官方账户余额 |
| Copy Conversation | 复制当前会话文本，包括状态说明 |
| Paste Response | 将回复粘贴至原应用的当前输入位置；部分回复明确标记为 Partial Response |
| Actions | `⌘K` |

## 快捷 AI 工作流

所有命令都能在 Raycast 中独立搜索，也可以在 Raycast Settings 中为常用命令分配全局快捷键。

| 命令                  | 用途                                                      |
| --------------------- | --------------------------------------------------------- |
| Chat with AI          | 自由提问，多轮聊天                                        |
| Ask Selected Text     | 捕获选中文字，并结合输入的问题提问                        |
| Summarize             | 对选中文字生成摘要                                        |
| Translate             | 翻译选中文字；可通过 Target language 启动参数覆盖默认语言 |
| Rewrite               | 改写选中文字                                              |
| Fix Writing           | 修正拼写、语法及标点                                      |
| Custom Action         | 选择自定义或内置 Prompt 模板处理文本                      |
| Replace Selected Text | 选择模板，确认后自动生成并替换原选中文字                  |
| Manage AI Settings    | 管理所有模型配置和 Prompt 模板                            |

除了自由聊天，工作流会先读取选中文字；如果没有找到选区，可以手动输入或粘贴文本。Ask Selected Text 会在没有选区时提示并保留问题草稿，而不是直接发送一个缺少上下文的问题。直接执行 Summarize、Translate、Rewrite 或 Fix Writing 时，若有选区会自动开始流式处理。

### Prompt 模板

在 **Manage AI Settings** 的 Prompt Templates 中，可编辑或恢复内置模板、新建任意数量的自定义模板、指定每个模板使用的模型配置。用 `{{language}}` 引用翻译目标语言。模板提示作为系统消息，实际选中文字作为用户消息，保持文本完整；模板只用于新会话的首次成功处理及其重试，之后可正常追问。重新生成某轮保留该轮原先的工作流提示。

### 预览后手动写回

用 **Rewrite** 或 **Fix Writing** 处理原应用的选区后，打开 `⌘K → Preview Changes` 对照完整原文和修改结果。仅当你在预览页选择 **Replace Original Selection** 时才尝试写回，写回前会再次核对应用与选区。不确定时可以返回或只复制结果。手动输入、未完成的结果、追问和无法识别原应用的选区不会提供此操作。

### 自动替换

选中文字 → **Replace Selected Text** → 选择模板 → 确认 **Generate and Replace**。生成完整且成功后，扩展会重新读取前台应用和选区，只有应用身份和文本仍与启动时一致才调用 Raycast 的粘贴 API。停止、失败、取消或检测到变化均不会自动替换。重试或重新生成不会再次获得自动替换权限，结果会提示未粘贴；请手动使用 Paste Response 或重新启动 Replace Selected Text。Raycast API 无法提供原选区的原子锁定，因此在替换完成前请保持原应用和选区不变。

## 用量及费用

右侧显示最近一次请求的实际 token 用量（输入、输出和总数）、预估美元费用、当前账户余额以及会话累计 token 和费用。统计来自服务端 SSE `usage`，并非本地猜测；缺少 usage 时明确显示不可用，生成期间显示 Pending。**View Request Details** 补充 endpoint 主机、状态、耗时和缓存命中数。

- 配置输入、输出单价后，按已报告用量估算美元费用。若配置了缓存输入单价且提供商报告缓存命中数，则按该价格计算；否则按普通输入价格计算。
- 对受支持的 DeepSeek 官方模型，在未配置任何自定义价格时，使用内置的[官方定价](https://api-docs.deepseek.com/quick_start/pricing/)快照（2026-12-09）估算峰谷费用范围。未知模型、部分自定义价格或不支持的代理不会猜测价格。所有费用都是估算，不是实际账单。
- 会话累计统计包含已结束的请求尝试，包括停止、失败和重新生成；例如 `82 · 2/3` 表示三次尝试中仅两次报告用量，总计 82 tokens。费用覆盖数同理。**View Session Usage** 提供详细汇总。
- DeepSeek 官方 endpoint 使用当前模型配置的 Key 查询[官方余额 API](https://api-docs.deepseek.com/api/get-user-balance/)。首次展示、请求结束、账户切换时自动刷新，也可使用 **Refresh Account Balance**。按原币种展示 CNY/USD，不做汇率换算，不将账户余额变化当作单次实际扣费。其他兼容服务显示 Not supported；取余额失败不会中断对话。

## 隐私与数据

- 不持久化用户消息、模型回复、选中文字、会话历史或会话用量。服务端单独返回的推理文本在接收后丢弃，仅保留思考状态。关闭命令或 New Chat 就结束当前会话。通过复制操作获取的回答、原文及会话文本标记为 `concealed`，避免进入 Raycast Clipboard History。
- 只有模型配置、Prompt 模板和默认凭据绑定信息保存在 Raycast 的[加密本地数据库](https://developers.raycast.com/api-reference/storage)中；默认 Key 使用 Raycast 的密码 Preferences。
- 对话仅发送至当前配置的 API endpoint。仅对 DeepSeek 官方配置额外请求 `https://api.deepseek.com/user/balance`，不附带聊天内容，也不将代理凭据发送至 DeepSeek。两个接口均不跟随 HTTP 重定向。失败或中断的答案和模型推理内容不进入后续上下文。
- 暂不自动截断长对话，极长会话可能达到服务端上下文限制。没有持久会话历史命令。

## 开发与测试

```bash
npm test           # 纯逻辑、模拟 SSE 和本地 HTTP 集成测试，无真实 API Key
npm run typecheck  # TypeScript 类型检查
npm run lint       # Raycast manifest、图标、ESLint 和 Prettier 校验
npm run build      # 构建所有 9 个 Raycast 命令
```

架构：

- `src/lib/model.ts`：模型配置、参数定义、迁移、价格估算和凭据编辑规则。
- `src/lib/chat-api.ts`：OpenAI 兼容请求及类型化 SSE 事件。
- `src/lib/chat-session.ts`：可独立测试的会话状态机、取消、重新生成、节流与统计；区分最近请求尝试与保留的回答。
- `src/lib/billing.ts` / `account-balance.ts`：费用估算、官方余额协议与凭据边界；`usage-presentation.ts` 将请求和会话统计投影为精简的原生信息栏。
- `src/lib/settings.ts` / `workflow.ts`：版本化设置、模板及工作流启动计划（不依赖 Raycast）。
- `src/lib/selection.ts` / `raycast-selection.ts`：可注入的选区操作接口及 Raycast 适配器。
- `src/hooks/`：React 订阅、设置加载、会话与工作流状态连接。
- `src/components/`：原生聊天、模型选择、配置与模板表单；入口文件只负责声明各命令。
- `tests/`：协议、模型、设置、会话、选区、工作流及真实 loopback HTTP 测试。

更多：[产品定位决策：轻量 AI 入口](docs/adr/0001-lightweight-ai-entry.md)、[轻量化对话窗口设计与实机截图](docs/chat-design.md)、[初版 DeepSeeker 对比调研](docs/raycast-deepseek-comparison.md)、[实现与优化记录](docs/implementation-review.md)。
