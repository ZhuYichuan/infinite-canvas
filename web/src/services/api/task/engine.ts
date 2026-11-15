import { resolveModelChannel, type AiConfig, type ModelChannel } from "@/stores/use-config-store";
import type { WorkflowModelProfile } from "../models/types";
import {
    BUILTIN_IMAGE_WORKFLOW_MODELS,
    BUILTIN_VIDEO_WORKFLOW_MODELS,
    BUILTIN_TEXT_WORKFLOW_MODELS,
    BUILTIN_AUDIO_WORKFLOW_MODELS_LIST,
    getModelProfile,
    validateModelExecution,
} from "../models";
import { getTaskDriver } from "./registry";
import { TaskExecutionError } from "./errors";
import type {
    TaskPollOptions,
    TaskResourceReference,
    TaskSnapshot,
    TaskSubmissionParams,
    TaskSubmitOptions,
} from "./types";
import { useTaskStore } from "@/stores/canvas/use-task-store";
import { resumeTask } from "./resume";
import { uploadImage } from "@/services/image-storage";
import { uploadMediaFile } from "@/services/file-storage";

export interface SubmitNodeTaskParams {
    nodeId: string;
    config: AiConfig;
    prompt: string;
    mode?: "image" | "video" | "text" | "audio" | string;
    size?: { width: number; height: number; aspectRatio?: string };
    seed?: number;
    count?: number;
    duration?: number;
    references?: TaskResourceReference[];
    options?: TaskSubmitOptions;
    metadata?: {
        nodeTitle?: string;
        nodeType?: string;
        modelName?: string;
        promptDigest?: string;
    };
    profile?: WorkflowModelProfile;
}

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
            const polledSnapshot = await driver.poll(jobId, channel, {
                signal: controller.signal,
                onProgress: (snapshot) => {
                    useTaskStore.getState().setTaskSnapshot(jobId, snapshot, nodeId);
                    options?.onProgress?.(snapshot);
                },
            });

            // 6. 自动将远端生成产物落盘到本地存储 (IndexedDB)
            const finalSnapshot = await this.persistSettledArtifacts(polledSnapshot);

            // 7. 标记终态并更新 Store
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
     * 画布节点统一生成提交接缝：
     * 依据配置与模态自动解析渠道与模型 Profile，执行前置 DSL 校验并派发至协议驱动，
     * 全流程自动向 useTaskStore 写入 TaskItemRecord 与流式快照更新。
     */
    async submitNodeTask(params: SubmitNodeTaskParams): Promise<TaskSnapshot> {
        const {
            nodeId,
            config,
            prompt,
            mode = "image",
            size,
            seed,
            count,
            duration,
            references = [],
            options,
            metadata,
            profile: explicitProfile,
        } = params;

        const customModel = metadata?.modelName || (mode === "video" ? config.videoModel : mode === "audio" ? config.audioModel : mode === "text" ? config.textModel : config.imageModel) || config.model;
        const channel = resolveModelChannel(config, customModel);
        if (!channel) {
            throw new TaskExecutionError("未找到有效的模型渠道配置", "execution_failed");
        }

        const profile = explicitProfile || getModelProfile(customModel) || this.resolveFallbackProfile(mode, customModel);
        if (!profile) {
            throw new TaskExecutionError(`未找到模型 ${customModel || mode} 的能力描述 Profile`, "execution_failed");
        }

        return this.submitTask({
            nodeId,
            profile,
            params: {
                prompt,
                size,
                seed,
                count,
                duration,
                references,
            },
            channel,
            options,
            metadata: {
                nodeTitle: metadata?.nodeTitle,
                nodeType: metadata?.nodeType || mode,
                modelName: metadata?.modelName || profile.name,
                promptDigest: metadata?.promptDigest || (prompt ? prompt.slice(0, 60) : undefined),
            },
        });
    }

    private resolveFallbackProfile(mode: string, modelName?: string): WorkflowModelProfile {
        const cleanName = modelName?.replace(/^.*::/, "") || "";
        const base = mode === "video"
            ? BUILTIN_VIDEO_WORKFLOW_MODELS[0]
            : mode === "audio"
              ? BUILTIN_AUDIO_WORKFLOW_MODELS_LIST[0]
              : mode === "text"
                ? BUILTIN_TEXT_WORKFLOW_MODELS[0]
                : BUILTIN_IMAGE_WORKFLOW_MODELS[0];
        if (!cleanName) return base;
        return {
            ...base,
            id: cleanName,
            name: cleanName,
        };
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
    async cancelTask(taskId: string, channel: ModelChannel): Promise<void> {
        const controller = this.activeControllers.get(taskId);
        if (controller) {
            controller.abort();
            this.activeControllers.delete(taskId);
        }

        const driver = getTaskDriver(channel.apiFormat || "comfyui");
        if (driver?.cancel) {
            try {
                await driver.cancel(taskId, channel);
            } catch {
                // Ignore cancel errors
            }
        }

        const record = useTaskStore.getState().getTaskRecord(taskId);
        const current = useTaskStore.getState().getTaskSnapshot(taskId) || record?.snapshot;
        const nodeId = record?.nodeId;
        useTaskStore.getState().setTaskSnapshot(taskId, {
            ...(current || { jobId: taskId }),
            jobId: taskId,
            phase: "cancelled",
            error: "任务已被中断取消",
        }, nodeId);
    }

    /**
     * 通过节点标识取消对应任务
     */
    async cancelTaskByNodeId(nodeId: string, channel?: ModelChannel): Promise<void> {
        // 先尝试通过内存中的 activeControllers 直接中断
        for (const [jobId, controller] of this.activeControllers.entries()) {
            if (jobId === nodeId) {
                controller.abort();
                this.activeControllers.delete(jobId);
            }
        }

        const taskId = useTaskStore.getState().nodeTaskMap[nodeId];
        if (taskId) {
            const controller = this.activeControllers.get(taskId);
            if (controller) {
                controller.abort();
                this.activeControllers.delete(taskId);
            }
            if (channel) {
                await this.cancelTask(taskId, channel);
            }
        }
    }

    /**
     * 批量取消所有活跃任务
     */
    async cancelAllTasks(channel: ModelChannel): Promise<void> {
        // 1. 中断所有内存中的活跃 Controller
        for (const controller of this.activeControllers.values()) {
            controller.abort();
        }
        this.activeControllers.clear();

        // 2. 收集所有未决任务 (包括持久化恢复的与在途的)
        const records = Object.values(useTaskStore.getState().taskRecords);
        const unsettledIds = new Set<string>();
        for (const rec of records) {
            if (rec.snapshot?.phase === "pending" || rec.snapshot?.phase === "running") {
                unsettledIds.add(rec.taskId);
            }
        }

        // 3. 对每个未决任务调用 cancelTask 并在 store 中标记为 cancelled
        await Promise.allSettled(
            Array.from(unsettledIds).map((taskId) => this.cancelTask(taskId, channel)),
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
        const rawSnapshot = await resumeTask(jobId, channel, {
            ...options,
            onProgress: (snap) => {
                useTaskStore.getState().setTaskSnapshot(jobId, snap, nodeId);
                options?.onProgress?.(snap);
            },
        });
        const snapshot = await this.persistSettledArtifacts(rawSnapshot);
        useTaskStore.getState().setTaskSnapshot(jobId, snapshot, nodeId);
        return snapshot;
    }

    /**
     * 自动将远端生成的二进制产物拉取并持久化至本地 IndexedDB
     */
    async persistSettledArtifacts(snapshot: TaskSnapshot): Promise<TaskSnapshot> {
        if (snapshot.phase !== "success" || !snapshot.artifacts?.length) {
            return snapshot;
        }

        const settledArtifacts = await Promise.all(
            snapshot.artifacts.map(async (artifact) => {
                try {
                    if (artifact.type === "image" && artifact.url && !artifact.storageKey && !artifact.assetId) {
                        const uploaded = await uploadImage(artifact.url);
                        return {
                            ...artifact,
                            url: uploaded.url,
                            assetId: uploaded.storageKey,
                            storageKey: uploaded.storageKey,
                            width: artifact.width || uploaded.width,
                            height: artifact.height || uploaded.height,
                        };
                    }
                    if ((artifact.type === "video" || artifact.type === "audio") && artifact.url && !artifact.storageKey && !artifact.assetId) {
                        const uploaded = await uploadMediaFile(artifact.url, artifact.type);
                        return {
                            ...artifact,
                            url: uploaded.url,
                            assetId: uploaded.storageKey,
                            storageKey: uploaded.storageKey,
                        };
                    }
                } catch (err) {
                    // Fall back to original artifact if upload fails (e.g. offline test environment)
                }
                return artifact;
            }),
        );

        return {
            ...snapshot,
            artifacts: settledArtifacts,
        };
    }

    /**
     * 认领任务结果 (Claim settled task artifact)
     */
    claimTaskResult(jobId: string): TaskSnapshot | undefined {
        return useTaskStore.getState().getTaskSnapshot(jobId);
    }

    /**
     * 通过节点 ID 认领任务结果
     */
    claimTaskResultByNodeId(nodeId: string): TaskSnapshot | undefined {
        return useTaskStore.getState().getTaskByNodeId(nodeId);
    }
}

export const taskEngine = new TaskEngine();
