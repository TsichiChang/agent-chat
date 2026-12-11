# Issue tracker: GitHub

工单和规格都在 `TsichiChang/agent-chat` 的 GitHub Issues。技能要求发布规格时创建 issue；要求获取 ticket 时读取对应 issue。以下 `gh` 命令在仓库内运行。首次写入前，用 `gh repo view --json nameWithOwner` 核对目标；如果不匹配，先确认，不向上游仓库写入。

- 创建：`gh issue create --title "…" --body-file <file>`。
- 查看：`gh issue view <n> --json number,title,body,labels,comments`。分流队列用 `gh issue list --state open --label <label>`。
- 拆分：优先使用 GitHub 子工单及原生阻塞关系；不支持时，在子工单正文写 `Part of #<parent>` 或 `Blocked by: #<n>`。只有所有阻塞项都关闭时才能开工。
- 更新：用 `gh issue edit` 添加或移除标签。关闭时先用 `gh issue comment` 说明原因，再用 `gh issue close`。

PRs as a request surface: no.
