import { describe, expect, it, vi, beforeEach } from "vitest";
import { ComfyuiTaskDriver, comfyuiTaskDriver } from "../drivers/comfyui-driver";
import type { TaskSubmissionParams } from "../types";
import { TaskExecutionError } from "../errors";
import type { ComfyuiModelProfile } from "@/services/api/models/types";
import type { ModelChannel } from "@/stores/use-config-store";
import * as comfyApi from "../../comfyui";

vi.mock("../../comfyui", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../comfyui")>();
    return {
        ...actual,
        submitJob: vi.fn(),
        uploadComfyuiAsset: vi.fn(),
        cancelJob: vi.fn(),
        queryComfyuiJobStatus: vi.fn(),
        pollJobRaw: vi.fn(),
    };
});

vi.mock("../../comfyui-default-workflows", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../comfyui-default-workflows")>();
    return {
        ...actual,
        getWorkflowForModelProfile: vi.fn(() => ({
            id: "mock-wf-id",
            name: "Mock Workflow",
            json: {
                "1": {
                    _meta: { title: "prompt" },
                    inputs: { text: "old prompt" },
                },
                "2": {
                    _meta: { title: "seed" },
                    inputs: { seed: 0 },
                },
                "3": {
                    _meta: { title: "ref_image_01" },
                    inputs: { image: "" },
                },
            },
        })),
    };
});

describe("ComfyuiTaskDriver.submitTask", () => {
    const mockChannel: ModelChannel = {
        id: "test-channel",
        name: "Test Local ComfyUI",
        baseUrl: "http://127.0.0.1:8188",
        apiKey: "",
        apiFormat: "comfyui",
        models: [],
    };

    const mockProfile: ComfyuiModelProfile = {
        id: "t2i-mock-profile",
        name: "Mock T2I Model",
        capability: "image",
        protocol: "comfyui",
        category: "t2i",
        capabilityConfig: {
            version: 1,
            references: { maxImages: 1 },
            size: { parameter: "size", values: ["1024x1024"], default: "1024x1024", allowCustom: false },
        },
        slotMapping: { prompt: "prompt", seed: "seed" },
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("submits a task and returns jobId and initialSnapshot", async () => {
        vi.mocked(comfyApi.submitJob).mockResolvedValue("job-123");
        vi.mocked(comfyApi.uploadComfyuiAsset).mockResolvedValue("uploaded_image.png");

        const params: TaskSubmissionParams = {
            prompt: "a majestic mountain sunrise",
            size: { width: 1024, height: 1024 },
            seed: 12345,
            references: [
                {
                    id: "ref-1",
                    type: "image",
                    dataUrl: "data:image/png;base64,mockdata",
                    name: "ref.png",
                },
            ],
        };

        const result = await comfyuiTaskDriver.submitTask(mockProfile, params, mockChannel);

        expect(result.jobId).toBe("job-123");
        expect(result.initialSnapshot?.phase).toBe("pending");
        expect(comfyApi.uploadComfyuiAsset).toHaveBeenCalledWith(
            "http://127.0.0.1:8188",
            "",
            "data:image/png;base64,mockdata",
            "ref.png",
            undefined,
        );
        expect(comfyApi.submitJob).toHaveBeenCalledTimes(1);

        const submittedWorkflow = vi.mocked(comfyApi.submitJob).mock.calls[0][0] as Record<string, { inputs: Record<string, unknown> }>;
        expect(submittedWorkflow["1"].inputs.text).toBe("a majestic mountain sunrise");
        expect(submittedWorkflow["2"].inputs.seed).toBe(12345);
        expect(submittedWorkflow["3"].inputs.image).toBe("uploaded_image.png");
    });

    it("aborts early if signal is already cancelled", async () => {
        const controller = new AbortController();
        controller.abort();

        const params: TaskSubmissionParams = {
            prompt: "a fast car",
        };

        let caught: unknown;
        try {
            await comfyuiTaskDriver.submitTask(mockProfile, params, mockChannel, { signal: controller.signal });
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(TaskExecutionError);
        expect((caught as TaskExecutionError).category).toBe("cancelled");
    });

    it("prioritizes comfyuiProxyUrl over stale baseUrl and strips trailing slash", async () => {
        const channelWithStaleBaseUrl: ModelChannel = {
            id: "channel-2",
            name: "渠道 2",
            baseUrl: "http://127.0.0.1:8188",
            comfyuiProxyUrl: "http://192.168.31.188:8188/",
            apiKey: "",
            comfyuiProxyToken: "test-token",
            apiFormat: "comfyui",
            models: [],
        };

        const params: TaskSubmissionParams = {
            prompt: "cyberpunk skyline",
        };

        await comfyuiTaskDriver.submitTask(mockProfile, params, channelWithStaleBaseUrl);

        expect(comfyApi.submitJob).toHaveBeenCalledWith(
            expect.anything(),
            "http://192.168.31.188:8188",
            "test-token",
        );
    });
});
