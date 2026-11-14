import { describe, expect, it, vi, beforeEach } from "vitest";
import { taskEngine, TaskEngine } from "../engine";
import { registerTaskDriver, resetTaskDrivers } from "../registry";
import type { TaskLifecycleDriver, TaskSnapshot, TaskSubmissionParams } from "../types";
import type { ComfyuiModelProfile } from "@/services/api/models/types";
import type { ModelChannel } from "@/stores/use-config-store";
import { useTaskStore } from "@/stores/canvas/use-task-store";
import { TaskExecutionError } from "../errors";

describe("TaskEngine", () => {
    const mockChannel: ModelChannel = {
        id: "mock-channel",
        name: "Mock Channel",
        baseUrl: "http://127.0.0.1:8188",
        apiKey: "",
        apiFormat: "mock",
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
});
