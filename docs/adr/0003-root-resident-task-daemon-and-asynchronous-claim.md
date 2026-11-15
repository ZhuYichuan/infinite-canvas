# 0003. 根常驻任务守护进程 (TaskDaemon) 与异步票据取货 (Ticket-and-Claim)

- 状态：已采纳
- 日期：2026-11-15

## 背景

此前画布生成流程存在严重的生命周期错位：
1. **生命周期受制于组件树**：生成任务的 `await` 运行在 `project.tsx` 的函数闭包中。一旦用户切换画布、离开页面或进入配置中心，页面组件卸载导致等待闭包被丢弃，即使 ComfyUI 8188 跑完了图片，前端也没有后台服务去下载并持久化到 IndexedDB。
2. **状态非持久化**：`useTaskStore` 为纯内存 Zustand store，刷新网页或重新打开后任务流水被全量重置。
3. **断点接续脆弱**：系统只能依赖 `project.tsx` 挂载后的中断检测扫描，重新调用 ComfyUI `/history` 接口做补救查询，若用户不打开该画布，任务永远停留在未决状态。

## 决策

1. **TaskEngine 上提为应用根常驻任务守护进程 (TaskDaemon)**：
   - 在应用入口 (`main.tsx` / `ClientRootInit`) 启动 `taskDaemon` 单例；
   - `useTaskStore` 接入 `localForageStorage` 实现 IndexedDB 本地持久化；
   - ComfyUI 运算完成后，由 `TaskDaemon` 在后台自动下载二进制图片/视频并调用 `uploadImage`/`uploadMediaFile` 存入 IndexedDB，生成永久 `storageKey` 写入终态快照。

2. **画布交互重构为异步票据与取货契约 (Ticket-and-Claim)**：
   - 节点点击生成时秒级返回 `taskId`（即发即弃），节点 `metadata` 记录 `{ status: "loading", jobId }`；
   - 画布在前台时通过 `useTaskStatus(nodeId)` 响应式读取进度与算子状态；
   - 画布重新挂载时，未决节点凭 `metadata.jobId` 向 `taskDaemon` 认领（Claim）已持久化的产物；
   - 彻底删除 `project.tsx` 中的阻塞式长 Promise 与繁琐的“刷新中断重查”弹窗逻辑。

3. **冷启动静默自愈**：
   - 应用冷启动时，`TaskDaemon` 自动恢复未完成的任务（`pending` / `running`），静默向 ComfyUI `/history` 探活并对齐终态。

## 后果

- **收益**：
  - 用户随时切换页面、关闭画布或刷新网页，后台生成与产物落盘零中断；
  - 画布代码大幅精简，彻底剥离长时异步轮询与网络重试的脏活；
  - 任务中心数据在跨会话间持久保留。
- **代价与权衡**：
  - 任务记录与产物落盘到浏览器 IndexedDB，需注意存储配额清理（沿用已有的 `cleanupAssetImages` 清理机制）；
  - 画布节点状态从“等待外部注入”变为“主动认领/响应式订阅”，需要确保节点挂载时的认领幂等性。
