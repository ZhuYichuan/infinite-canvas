import type { ModelChannel } from "@/stores/use-config-store";
import type { WorkflowModelProfile } from "../models/types";
import { validateModelExecution } from "../models";
import { getTaskDriver } from "./registry";
import { TaskExecutionError } from "./errors";
import type {
    TaskPollOptions,
    TaskSnapshot,
    TaskSubmissionParams,
    TaskSubmitOptions,
} from "./types";
import { useTaskStore } from "@/stores/canvas/use-task-store";
import { resumeTask } from "./resume";

export interface SubmitTaskRequest {
    nodeId: string;
    profile: WorkflowModelProfile;
    params: TaskSubmissionParams;
    channel: ModelChannel;
    options?: TaskSubmitOptions;
    metadata?: {
        nodeTitle?: string;
        nodeType?: "image" | "video" | "text" | "audio" | string;
        modelName?: string;
        promptDigest?: string;
    };
}

export class TaskEngine {
    private activeControllers = new Map<string, AbortController>();

    /**
     * 提交新任务至调度引擎
     */
    async submitTask(req: SubmitTaskRequest): Promise<TaskSnapshot> {
        const { nodeId, profile, params, channel, options } = req;

        // 1. 模型 DSL 约束前置强校验 (Fail-loud)
        const references = params.references || [];
        const imageCount = references.filter((r) => r.type === "image").length;
        const videoCount = references.filter((r) => r.type === "video").length;
        const audioCount = references.filter((r) => r.type === "audio").length;

        const promptLimit = profile.capabilityConfig?.references?.promptMaxChars;
        if (promptLimit && params.prompt && params.prompt.length > promptLimit) {
            throw new TaskExecutionError(
                `提示词长度 (${params.prompt.length}) 超出模型上限 (${promptLimit})`,
                "execution_failed",
            );
        }

        validateModelExecution(profile, {
            imagesCount: imageCount,
            videosCount: videoCount,
            audiosCount: audioCount,
            size: params.size ? `${params.size.width}x${params.size.height}` : undefined,
            duration: params.duration,
        });

        // 2. 匹配协议驱动
        const driver = getTaskDriver(profile.protocol);
        if (!driver || !driver.submitTask) {
            throw new TaskExecutionError(`驱动未实现提交能力: ${profile.protocol}`, "execution_failed");
        }

        // 3. 创建中断控制器
        const controller = new AbortController();
        if (options?.signal) {
            options.signal.addEventListener("abort", () => controller.abort(), { once: true });
        }

        let jobId = "";
        try {
            // 4. 调用驱动提交
            const submitResult = await driver.submitTask(profile, params, channel, {
                ...options,
                signal: controller.signal,
                onProgress: (snapshot) => {
                    if (snapshot.jobId) {
                        useTaskStore.getState().setTaskSnapshot(snapshot.jobId, snapshot, nodeId);
                    }
                    options?.onProgress?.(snapshot);
                },
            });

            jobId = submitResult.jobId;
            this.activeControllers.set(jobId, controller);

            // 更新初始状态并记录任务元数据
            const initialSnapshot: TaskSnapshot = submitResult.initialSnapshot || {
                jobId,
                phase: "pending",
                queuePosition: 1,
            };
            useTaskStore.getState().recordTask({
                taskId: jobId,
                nodeId,
                nodeTitle: req.metadata?.nodeTitle,
                nodeType: req.metadata?.nodeType || profile.capability,
                modelName: req.metadata?.modelName || profile.name,
                promptDigest: req.metadata?.promptDigest || (params.prompt ? params.prompt.slice(0, 60) : undefined),
                createdAt: Date.now(),
                snapshot: initialSnapshot,
            });

            // 5. 挂载轮询与进度监听
            const finalSnapshot = await driver.poll(jobId, channel, {
                signal: controller.signal,
                onProgress: (snapshot) => {
                    useTaskStore.getState().setTaskSnapshot(jobId, snapshot, nodeId);
                    options?.onProgress?.(snapshot);
                },
            });

            // 6. 标记终态并更新 Store
            useTaskStore.getState().setTaskSnapshot(jobId, finalSnapshot, nodeId);
            return finalSnapshot;
        } catch (err) {
            const taskErr = err instanceof TaskExecutionError
                ? err
                : new TaskExecutionError(
                      err instanceof Error ? err.message : String(err),
                      "execution_failed",
                      { jobId, causeError: err },
                  );

            const errSnapshot: TaskSnapshot = {
                jobId: jobId || `err-${nodeId}`,
                phase: taskErr.category === "cancelled" ? "cancelled" : "error",
                error: taskErr.message,
            };

            const storeKey = jobId || `err-${nodeId}`;
            useTaskStore.getState().setTaskSnapshot(storeKey, errSnapshot, nodeId);

            throw taskErr;
        } finally {
            if (jobId) {
                this.activeControllers.delete(jobId);
            }
        }
    }

    /**
     * 重试任务
     */
    async retryTask(req: SubmitTaskRequest): Promise<TaskSnapshot> {
        return this.submitTask(req);
    }

    /**
     * 取消指定任务
     */
    async cancelTask(taskId: string, channel: ModelChannel, protocol?: string): Promise<void> {
        const controller = this.activeControllers.get(taskId);
        if (controller) {
            controller.abort();
            this.activeControllers.delete(taskId);
        }

        const driver = getTaskDriver(protocol || channel.apiFormat);
        if (driver?.cancel) {
            try {
                await driver.cancel(taskId, channel);
            } catch {
                // Ignore cancel errors
            }
        }

        const current = useTaskStore.getState().getTaskSnapshot(taskId);
        if (current) {
            useTaskStore.getState().setTaskSnapshot(taskId, {
                ...current,
                phase: "cancelled",
                error: "任务已被中断取消",
            });
        }
    }

    /**
     * 通过节点标识取消对应任务
     */
    async cancelTaskByNodeId(nodeId: string, channel: ModelChannel, protocol?: string): Promise<void> {
        const taskId = useTaskStore.getState().nodeTaskMap[nodeId];
        if (taskId) {
            await this.cancelTask(taskId, channel, protocol);
        }
    }

    /**
     * 批量取消所有活跃任务
     */
    async cancelAllTasks(channel: ModelChannel, protocol?: string): Promise<void> {
        const activeIds = Array.from(this.activeControllers.keys());
        await Promise.allSettled(
            activeIds.map((taskId) => this.cancelTask(taskId, channel, protocol)),
        );
    }

    /**
     * 批量接续恢复一组任务
     */
    async resumeTasks(items: Array<{ jobId: string; nodeId: string; channel: ModelChannel; options?: TaskPollOptions }>): Promise<TaskSnapshot[]> {
        return Promise.all(
            items.map((item) => this.resumeTask(item.jobId, item.nodeId, item.channel, item.options)),
        );
    }

    /**
     * 接续刷新恢复指定任务
     */
    async resumeTask(jobId: string, nodeId: string, channel: ModelChannel, options?: TaskPollOptions): Promise<TaskSnapshot> {
        const snapshot = await resumeTask(jobId, channel, {
            ...options,
            onProgress: (snap) => {
                useTaskStore.getState().setTaskSnapshot(jobId, snap, nodeId);
                options?.onProgress?.(snap);
            },
        });
        useTaskStore.getState().setTaskSnapshot(jobId, snapshot, nodeId);
        return snapshot;
    }
}

export const taskEngine = new TaskEngine();
