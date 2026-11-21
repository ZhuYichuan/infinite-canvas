import { resolveModelChannel, useConfigStore, type ModelChannel } from "@/stores/use-config-store";
import { useTaskStore, type TaskItemRecord } from "@/stores/canvas/use-task-store";
import { taskEngine } from "./engine";

/**
 * 根常驻任务守护进程 (TaskDaemon)
 * 在系统启动时初始化并常驻在后台，脱离具体画布生命周期，负责：
 * 1. 冷启动自检：从 IndexedDB 扫描未决任务并在后台静默探活与接续恢复
 * 2. 持续守护心跳：定期清理与接管可能掉线的未决任务
 * 3. 产物自闭环落盘追踪
 */
export class TaskDaemon {
    private isRunning = false;
    private checkTimer: ReturnType<typeof setInterval> | null = null;
    private inFlightProbes = new Set<string>();

    /**
     * 启动常驻后台守护服务
     */
    start(): void {
        if (this.isRunning) return;
        this.isRunning = true;

        // 首次启动执行冷启动探活自愈
        void this.coldStart();

        // 启动后台定时心跳守护，防止漏跑任何在途未决任务 (每 15 秒扫描一次)
        this.checkTimer = setInterval(() => {
            void this.sweepUnsettledTasks();
        }, 15000);
    }

    /**
     * 停止守护服务
     */
    stop(): void {
        this.isRunning = false;
        if (this.checkTimer) {
            clearInterval(this.checkTimer);
            this.checkTimer = null;
        }
        this.inFlightProbes.clear();
    }

    /**
     * 获取当前守护进程运行状态
     */
    isActive(): boolean {
        return this.isRunning;
    }

    /**
     * 冷启动探活自愈：
     * 等待 store 水合完成后，提取所有未决任务并在后台静默探活
     */
    async coldStart(): Promise<void> {
        this.isRunning = true;
        let attempts = 0;
        while (!useTaskStore.getState().hydrated && attempts < 15) {
            await new Promise((r) => setTimeout(r, 100));
            attempts++;
        }

        await this.sweepUnsettledTasks();
    }

    /**
     * 扫描并恢复所有在途未决任务 (pending | running)
     */
    async sweepUnsettledTasks(): Promise<void> {
        if (!this.isRunning) return;

        const config = useConfigStore.getState().config;
        const channel = resolveModelChannel(config);
        if (!channel) return;

        const records = Object.values(useTaskStore.getState().taskRecords);
        const unsettled = records.filter((rec) => {
            const phase = rec.snapshot?.phase;
            // 忽略未获得真实远端 jobId 的本地在途临时占位任务（由前台在收到 submitted 事件后换取真实 jobId）
            if (rec.taskId === rec.nodeId && Date.now() - rec.createdAt < 60000) {
                return false;
            }
            return (phase === "pending" || phase === "running") && !this.inFlightProbes.has(rec.taskId);
        });

        if (!unsettled.length) return;

        await Promise.allSettled(
            unsettled.map((record) => this.recoverTask(record, channel)),
        );
    }

    /**
     * 恢复单个未决任务
     */
    async recoverTask(record: TaskItemRecord, channel: ModelChannel): Promise<void> {
        const taskId = record.taskId;
        if (this.inFlightProbes.has(taskId)) return;

        this.inFlightProbes.add(taskId);
        try {
            await taskEngine.resumeTask(taskId, record.nodeId, channel);
        } catch (err) {
            const isCancelled = err instanceof Error && err.message.includes("取消");
            const isLost = err instanceof Error && err.message.includes("丢失");
            const phase = isCancelled ? "cancelled" : isLost ? "lost" : "error";
            const errorMsg = err instanceof Error ? err.message : String(err);

            useTaskStore.getState().setTaskSnapshot(taskId, {
                jobId: taskId,
                phase,
                error: errorMsg,
            }, record.nodeId);
        } finally {
            this.inFlightProbes.delete(taskId);
        }
    }
}

export const taskDaemon = new TaskDaemon();
