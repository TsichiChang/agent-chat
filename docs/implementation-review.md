# 实现与自优化记录

目标：完成 P0、除持久会话历史外的 P1、快捷工作流 P2、P3 高级功能。约束：不存储聊天历史和选中文字；可持久化模型配置及 Prompt 模板。

## 功能验收

| 范围 | 实现                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- |
| P0   | 默认模型 `deepseek-flash`；只在 DeepSeek 官方 endpoint 上兼容迁移 `deepseek-chat` / `deepseek-reasoner`，保留旧思考意图               |
| P1   | 多模型配置与对话中切换；对最后一轮已完成回答重新生成、失败请求重试；选中文字提问、启动查询参数、粘贴结果                              |
| P2   | Chat with AI、Ask Selected Text、Summarize、Translate、Rewrite、Fix Writing、Custom Action；由于明确排除会话历史，不提供 Chat History |
| P3   | 服务端实际 token 用量、请求耗时、可配置费用估算、模型参数、Prompt 模板管理、自动替换选区                                              |

## 自优化过程

不是单纯检查格式；每一轮都有实际代码调整。第一轮之前已有完整的功能基线，随后按下列维度进行针对性的重构和边界改进。

| 轮次 | 关注点                 | 实际优化                                                                                                                                            |
| ---- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | 会话领域接口           | `ChatSession` 独立于 React，采用只读快照、单请求生命周期、独立 `send` / `regenerateLast` 接口；重新生成失败不会丢掉已有有效回答                     |
| 2    | HTTP 与流式协议        | 预取消不发起请求；错误正文有限读取、凭据遮蔽、合法 usage 解析；处理 finish marker 后的用量与截断错误                                                |
| 3    | 模型参数的数据驱动设计 | 集中参数名称、API wire key、范围和整数校验，配置表单复用同一份规格；支持 `max_completion_tokens`，两种输出上限互斥                                  |
| 4    | 配置持久化和凭据隔离   | 版本化存储双向校验及模板引用约束；修改 endpoint 时清除旧 Key，默认 Preferences 的旧凭据跨 endpoint 复用需确认                                       |
| 5    | 选区安全与依赖倒置     | 抽出 `createSelectionService` 端口，Raycast 仅作为适配器；采集前后检查应用身份，粘贴前再次检查原文本和取消状态                                      |
| 6    | Prompt 工作流语义      | 保留选中文本的原始空白和格式；模板指令只应用于首轮处理和该轮重试，后续可普通追问；无选区不静默自动提交 Ask Selected                                 |
| 7    | 原生交互状态           | 区分完整/部分回复的粘贴操作，生成期间不粘贴未完文本；自动替换期间锁定无关操作并支持取消；显示实际选定模型与 endpoint 主机                           |
| 8    | 用量与费用语义         | 缓存 input 单价可选；按已报告 usage 估算，不把未知用量显示为零费用；累积计入重新生成和失败尝试，避免统计随可见回答替换而丢失                        |
| 9    | 组件职责与依赖边界     | 将模型表单、Prompt 表单、模型选择器、设置状态与管理列表拆分；聊天视图不依赖设置管理界面                                                             |
| 10   | 工作流编排             | 从聊天渲染器抽出 `useWorkflowSession`；将 `chatStart`、`askSelectedStart` 和 `templateStart` 变为独立纯函数，实现统一入口、可测启动计划和可扩展模板 |
| 11   | 集成验证               | 在既有纯函数与模拟 SSE 测试之上加入真实 loopback HTTP 测试，覆盖切换 endpoint 的独立鉴权、实际 HTTP 多轮上下文和流式网络取消；不访问真实服务        |
| 12   | 最终兼容性检查         | 在建立请求前验证 Bearer Key 格式，避免无效 Header 错误暴露凭据；对不支持 usage 参数的服务提供可操作提示；原应用识别为 Raycast 本身时不自动替换      |

## 模块边界

`WorkflowEntry` → `ChatView` / `useWorkflowSession` → `ChatSession` → `streamChat`。

- `model.ts`、`settings.ts`、`workflow.ts`、`conversation.ts` 提供纯领域接口，UI 与测试使用同一套规则。
- `ChatSession` 拥有会话及请求状态；注入流式传输接口即可测试，不依赖 Raycast、React 或存储。
- `useChat` 通过 React `useSyncExternalStore` 订阅会话；卸载时取消正在运行的请求。
- `useSettings` 只持久化版本化模型配置和模板；聊天实现没有任何存储依赖。
- `createSelectionService` 注入选区读取和粘贴能力，可在不访问真实用户应用/剪贴板的情况下验证自动替换行为。

## 验证记录

- `npm run typecheck`：通过。
- `npm test`：31 个测试全部通过（包括真实 loopback HTTP 集成测试）。
- `npm run lint`：通过，无警告。
- `npm run build`：9 个 Raycast 命令全部成功构建。

测试根据新的需求和接口调整了旧的 delta 类型断言，并补充针对行为的测试，没有为满足不符合需求的断言而削弱实现。

未使用真实模型 API Key，也未操作用户真实应用选区或剪贴板。Raycast 原生 UI、辅助功能授权和真实服务兼容性仍需本地运行 `npm run dev` 后进行实机验收；自动替换依赖 Raycast 对选区与前台应用的识别，无法原子锁定外部应用的编辑状态。
