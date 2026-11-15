import { describe, expect, it, vi, beforeEach } from "vitest";
import { taskEngine, TaskEngine } from "../engine";
import { registerTaskDriver, resetTaskDrivers } from "../registry";
import type { TaskLifecycleDriver, TaskSnapshot, TaskSubmissionParams } from "../types";
import type { ComfyuiModelProfile } from "@/services/api/models/types";
import { defaultConfig, type AiConfig, type ModelChannel } from "@/stores/use-config-store";
import { useTaskStore } from "@/stores/canvas/use-task-store";
import { TaskExecutionError } from "../errors";

describe("TaskEngine", () => {
    const mockChannel: ModelChannel = {
        id: "mock-channel",
        name: "Mock Channel",
        baseUrl: "http://127.0.0.1:8188",
        apiKey: "",
        apiFormat: "comfyui",
        models: [],
    };

    const mockProfile: ComfyuiModelProfile = {
        id: "mock-model",
        name: "Mock Model",
        capability: "image",
        protocol: "comfyui",
        category: "t2i",
        capabilityConfig: {
            version: 1,
            references: { maxImages: 2 },
            size: { parameter: "size", values: ["1024x1024"], default: "1024x1024", allowCustom: false },
        },
        slotMapping: { prompt: "prompt" },
    };

    let inMemoryDriver: TaskLifecycleDriver;
    let submittedJobs: Array<{ profile: unknown; params: unknown }> = [];

    beforeEach(() => {
        resetTaskDrivers();
        useTaskStore.setState({ activeTasks: {}, nodeTaskMap: {} });
        submittedJobs = [];

        inMemoryDriver = {
            protocol: "comfyui",
            submitTask: vi.fn(async (profile, params) => {
                submittedJobs.push({ profile, params });
                return {
                    jobId: "job-mem-1",
                    initialSnapshot: { jobId: "job-mem-1", phase: "pending", queuePosition: 1 },
                };
            }),
            queryStatus: vi.fn(async (jobId) => ({
                jobId,
                phase: "running",
                progressPct: 50,
            })),
            poll: vi.fn(async (jobId, channel, options) => {
                options?.onProgress?.({
                    jobId,
                    phase: "running",
                    progressPct: 40,
                });
                return {
                    jobId,
                    phase: "success",
                    artifacts: [{ type: "image", url: "http://test.com/out.png", assetId: "out.png" }],
                };
            }),
            cancel: vi.fn(async () => {}),
        };

        registerTaskDriver("comfyui", inMemoryDriver);
    });

    it("validates parameters, dispatches submitTask, updates store, and settles on success", async () => {
        const params: TaskSubmissionParams = {
            prompt: "a beautiful sunset",
            size: { width: 1024, height: 1024 },
        };

        const result = await taskEngine.submitTask({
            nodeId: "node-1",
            profile: mockProfile,
            params,
            channel: mockChannel,
        });

        expect(result.jobId).toBe("job-mem-1");
        expect(result.phase).toBe("success");
        expect(result.artifacts).toHaveLength(1);
        expect(result.artifacts?.[0].type).toBe("image");

        // Verify driver called
        expect(inMemoryDriver.submitTask).toHaveBeenCalledTimes(1);
        expect(submittedJobs[0].params).toEqual(params);

        // Verify store has task snapshot
        const snapshot = useTaskStore.getState().getTaskByNodeId("node-1");
        expect(snapshot?.jobId).toBe("job-mem-1");
        expect(snapshot?.phase).toBe("success");
    });

    it("intercepts invalid parameters with Fail-loud before driver submission", async () => {
        const invalidParams: TaskSubmissionParams = {
            prompt: "too many images",
            references: [
                { id: "1", type: "image" },
                { id: "2", type: "image" },
                { id: "3", type: "image" }, // maxImages is 2
            ],
        };

        await expect(
            taskEngine.submitTask({
                nodeId: "node-2",
                profile: mockProfile,
                params: invalidParams,
                channel: mockChannel,
            }),
        ).rejects.toThrow();

        expect(inMemoryDriver.submitTask).not.toHaveBeenCalled();
    });

    it("cancels task and updates task snapshot to cancelled", async () => {
        const driverWithLongPoll: TaskLifecycleDriver = {
            ...inMemoryDriver,
            poll: vi.fn((jobId, channel, options) => {
                return new Promise((_, reject) => {
                    options?.signal?.addEventListener("abort", () => {
                        reject(new TaskExecutionError("任务已被中断取消", "cancelled", { jobId }));
                    });
                });
            }),
        };

        registerTaskDriver("comfyui", driverWithLongPoll);

        const executionPromise = taskEngine.submitTask({
            nodeId: "node-3",
            profile: mockProfile,
            params: { prompt: "run long" },
            channel: mockChannel,
        });

        // Small delay to let submit finish
        await new Promise((r) => setTimeout(r, 10));

        await taskEngine.cancelTaskByNodeId("node-3", mockChannel);

        let caught: unknown;
        try {
            await executionPromise;
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(TaskExecutionError);
        expect((caught as TaskExecutionError).category).toBe("cancelled");
        expect(driverWithLongPoll.cancel).toHaveBeenCalled();

        const snapshot = useTaskStore.getState().getTaskByNodeId("node-3");
        expect(snapshot?.phase).toBe("cancelled");
    });

    it("throws Fail-loud when prompt exceeds promptMaxChars", async () => {
        const profileWithLimit: ComfyuiModelProfile = {
            ...mockProfile,
            capabilityConfig: {
                ...mockProfile.capabilityConfig,
                references: { promptMaxChars: 10 },
            },
        };

        await expect(
            taskEngine.submitTask({
                nodeId: "node-prompt-limit",
                profile: profileWithLimit,
                params: { prompt: "This prompt is definitely longer than ten chars" },
                channel: mockChannel,
            }),
        ).rejects.toThrow("提示词长度");

        expect(inMemoryDriver.submitTask).not.toHaveBeenCalled();
    });

    it("does not count mask as image against maxImages", async () => {
        const paramsWithMask: TaskSubmissionParams = {
            prompt: "test mask",
            references: [
                { id: "img-1", type: "image" },
                { id: "img-2", type: "image" },
                { id: "mask-1", type: "mask" }, // Should not exceed maxImages: 2
            ],
        };

        const result = await taskEngine.submitTask({
            nodeId: "node-mask-test",
            profile: mockProfile,
            params: paramsWithMask,
            channel: mockChannel,
        });

        expect(result.jobId).toBe("job-mem-1");
        expect(inMemoryDriver.submitTask).toHaveBeenCalled();
    });

    it("supports retryTask delegating to submitTask", async () => {
        const result = await taskEngine.retryTask({
            nodeId: "node-retry",
            profile: mockProfile,
            params: { prompt: "retrying prompt" },
            channel: mockChannel,
        });

        expect(result.jobId).toBe("job-mem-1");
        expect(result.phase).toBe("success");
    });

    it("supports resumeTasks for batch task resumption", async () => {
        const results = await taskEngine.resumeTasks([
            {
                jobId: "job-1",
                nodeId: "node-batch-1",
                channel: mockChannel,
            },
            {
                jobId: "job-2",
                nodeId: "node-batch-2",
                channel: mockChannel,
            },
        ]);

        expect(results).toHaveLength(2);
        expect(results[0].jobId).toBe("job-1");
        expect(results[1].jobId).toBe("job-2");
    });

    it("records task item with metadata in useTaskStore when submitting task", async () => {
        await taskEngine.submitTask({
            nodeId: "node-with-meta",
            profile: mockProfile,
            params: { prompt: "sunset photo" },
            channel: mockChannel,
            metadata: {
                nodeTitle: "image-05",
                nodeType: "image",
                modelName: "Custom Mock Model",
                promptDigest: "sunset photo",
            },
        });

        const record = useTaskStore.getState().getTaskRecord("job-mem-1");
        expect(record).toBeDefined();
        expect(record?.nodeTitle).toBe("image-05");
        expect(record?.modelName).toBe("Custom Mock Model");
        expect(record?.snapshot.phase).toBe("success");
    });

    it("cancels all active tasks via cancelAllTasks", async () => {
        const driverWithLongPoll: TaskLifecycleDriver = {
            ...inMemoryDriver,
            submitTask: vi.fn(async (_profile, params: any) => ({
                jobId: params.prompt === "job-1" ? "long-1" : "long-2",
                initialSnapshot: { jobId: params.prompt === "job-1" ? "long-1" : "long-2", phase: "running" },
            })),
            poll: vi.fn((jobId, channel, options) => {
                return new Promise((_, reject) => {
                    options?.signal?.addEventListener("abort", () => {
                        reject(new TaskExecutionError("任务已被中断取消", "cancelled", { jobId }));
                    });
                });
            }),
            cancel: vi.fn(async () => {}),
        };

        registerTaskDriver("comfyui", driverWithLongPoll);

        const p1 = taskEngine.submitTask({
            nodeId: "n-1",
            profile: mockProfile,
            params: { prompt: "job-1" },
            channel: mockChannel,
        });

        const p2 = taskEngine.submitTask({
            nodeId: "n-2",
            profile: mockProfile,
            params: { prompt: "job-2" },
            channel: mockChannel,
        });

        await new Promise((r) => setTimeout(r, 10));

        await taskEngine.cancelAllTasks(mockChannel);

        await Promise.allSettled([p1, p2]);

        const s1 = useTaskStore.getState().getTaskSnapshot("long-1");
        const s2 = useTaskStore.getState().getTaskSnapshot("long-2");
        expect(s1?.phase).toBe("cancelled");
        expect(s2?.phase).toBe("cancelled");
    });

    it("submits canvas node generation via submitNodeTask and resolves channel and profile automatically", async () => {
        registerTaskDriver("comfyui", inMemoryDriver);

        const config: AiConfig = {
            ...defaultConfig,
            channels: [mockChannel],
            channelId: "mock-channel",
            imageModel: "mock-model",
        };

        const result = await taskEngine.submitNodeTask({
            nodeId: "node-canvas-1",
            config,
            prompt: "a majestic mountain",
            mode: "image",
            profile: mockProfile,
            references: [
                { id: "ref-1", type: "image", url: "http://example.com/ref.png" },
            ],
            metadata: {
                nodeTitle: "Image 1",
                modelName: "mock-model",
            },
        });

        expect(result.phase).toBe("success");
        expect(result.artifacts).toHaveLength(1);
        expect(result.artifacts?.[0].url).toBe("http://test.com/out.png");

        const record = useTaskStore.getState().getTaskRecord("job-mem-1");
        expect(record).toBeDefined();
        expect(record?.nodeId).toBe("node-canvas-1");
        expect(record?.nodeTitle).toBe("Image 1");
    });

    it("cancels task and cleans up bindings properly when cancelTaskByNodeId is called", async () => {
        const cancelFn = vi.fn(async () => {});
        const driverWithCancel: TaskLifecycleDriver = {
            ...inMemoryDriver,
            submitTask: vi.fn(async () => ({
                jobId: "job-cancel-test",
                initialSnapshot: { jobId: "job-cancel-test", phase: "running" },
            })),
            poll: vi.fn((jobId, channel, options) => {
                return new Promise((_, reject) => {
                    options?.signal?.addEventListener("abort", () => {
                        reject(new TaskExecutionError("任务已被中断取消", "cancelled", { jobId }));
                    });
                });
            }),
            cancel: cancelFn,
        };
        registerTaskDriver("comfyui", driverWithCancel);

        const taskPromise = taskEngine.submitTask({
            nodeId: "node-cancel-target",
            profile: mockProfile,
            params: { prompt: "testing cancel by node id" },
            channel: mockChannel,
        });

        await new Promise((r) => setTimeout(r, 10));

        // 验证 nodeTaskMap 记录了真实 jobId
        expect(useTaskStore.getState().nodeTaskMap["node-cancel-target"]).toBe("job-cancel-test");

        // 调用 cancelTaskByNodeId
        await taskEngine.cancelTaskByNodeId("node-cancel-target", mockChannel);

        await Promise.allSettled([taskPromise]);

        // 验证驱动的 cancel 被真实调用
        expect(cancelFn).toHaveBeenCalledWith("job-cancel-test", mockChannel);

        // 验证任务中心快照变为 cancelled
        const snap = useTaskStore.getState().getTaskSnapshot("job-cancel-test");
        expect(snap?.phase).toBe("cancelled");

        // 验证节点清理时 clearNodeTask 解绑
        useTaskStore.getState().clearNodeTask("node-cancel-target");
        expect(useTaskStore.getState().nodeTaskMap["node-cancel-target"]).toBeUndefined();
        // 且任务记录依然保留在任务中心流水账中
        expect(useTaskStore.getState().getTaskRecord("job-cancel-test")).toBeDefined();
    });

    it("autonomously persists settled image artifacts into storage and updates storageKey", async () => {
        const customDriver: TaskLifecycleDriver = {
            ...inMemoryDriver,
            submitTask: vi.fn(async () => ({
                jobId: "job-persist-test",
                initialSnapshot: { jobId: "job-persist-test", phase: "pending" },
            })),
            poll: vi.fn(async (jobId) => ({
                jobId,
                phase: "success",
                artifacts: [
                    { type: "image", url: "http://127.0.0.1:8188/view?filename=test.png", width: 512, height: 512 },
                ],
            })),
        };
        registerTaskDriver("comfyui", customDriver);

        // Mock fetch for image download
        const originalFetch = globalThis.fetch;
        globalThis.fetch = vi.fn(async () => ({
            blob: async () => new Blob(["fake-image-bytes"], { type: "image/png" }),
        })) as any;

        try {
            const finalSnapshot = await taskEngine.submitTask({
                nodeId: "node-persist-target",
                profile: mockProfile,
                params: { prompt: "persist test" },
                channel: mockChannel,
            });

            expect(finalSnapshot.phase).toBe("success");
            expect(finalSnapshot.artifacts?.[0].type).toBe("image");
            // 验证 storageKey 已生成并附加
            expect(finalSnapshot.artifacts?.[0].storageKey).toMatch(/^image:/);
            expect(finalSnapshot.artifacts?.[0].assetId).toBe(finalSnapshot.artifacts?.[0].storageKey);

            // 验证 store 中的记录也同步更新了 storageKey
            const stored = useTaskStore.getState().getTaskSnapshot("job-persist-test");
            expect(stored?.artifacts?.[0].storageKey).toBe(finalSnapshot.artifacts?.[0].storageKey);

            // 验证 claimTaskResult 与 claimTaskResultByNodeId
            const claimed = taskEngine.claimTaskResult("job-persist-test");
            expect(claimed?.phase).toBe("success");
            expect(claimed?.artifacts?.[0].storageKey).toBe(finalSnapshot.artifacts?.[0].storageKey);

            const claimedByNode = taskEngine.claimTaskResultByNodeId("node-persist-target");
            expect(claimedByNode?.phase).toBe("success");
            expect(claimedByNode?.jobId).toBe("job-persist-test");
        } finally {
            globalThis.fetch = originalFetch;
        }
    });
});
