import { describe, expect, it } from "vitest";
import { TaskExecutionError, isTaskRetryable } from "../errors";
import type { TaskSnapshot, TaskArtifact, TaskSubmissionParams, TaskResourceReference } from "../types";
import type { WorkflowModelProfile } from "@/services/api/models/types";

describe("Task Types and Domain Errors", () => {
    it("creates TaskExecutionError with correct properties and default retryability", () => {
        const netErr = new TaskExecutionError("连接中断", "network", { jobId: "job-1" });
        expect(netErr.category).toBe("network");
        expect(netErr.isRetryable).toBe(true);
        expect(netErr.jobId).toBe("job-1");
        expect(isTaskRetryable(netErr)).toBe(true);

        const timeoutErr = new TaskExecutionError("任务超时", "timeout");
        expect(timeoutErr.isRetryable).toBe(true);
        expect(isTaskRetryable(timeoutErr)).toBe(true);

        const cancelErr = new TaskExecutionError("已取消", "cancelled");
        expect(cancelErr.isRetryable).toBe(false);
        expect(isTaskRetryable(cancelErr)).toBe(false);

        const lostErr = new TaskExecutionError("任务丢失", "lost");
        expect(lostErr.isRetryable).toBe(false);
        expect(isTaskRetryable(lostErr)).toBe(false);

        const failedErr = new TaskExecutionError("执行失败", "execution_failed");
        expect(failedErr.isRetryable).toBe(false);
        expect(isTaskRetryable(failedErr)).toBe(false);

        // Custom override isRetryable
        const customRetry = new TaskExecutionError("失败可重试", "execution_failed", { isRetryable: true });
        expect(customRetry.isRetryable).toBe(true);
        expect(isTaskRetryable(customRetry)).toBe(true);
    });

    it("evaluates isTaskRetryable returns false for non-TaskExecutionError", () => {
        expect(isTaskRetryable(new Error("Generic"))).toBe(false);
        expect(isTaskRetryable(null)).toBe(false);
        expect(isTaskRetryable(undefined)).toBe(false);
        expect(isTaskRetryable("error")).toBe(false);
    });

    it("constructs type-safe TaskSnapshot and TaskArtifact structures", () => {
        const artifacts: TaskArtifact[] = [
            { type: "image", url: "http://127.0.0.1:8188/view?filename=test.png", assetId: "test.png", width: 1024, height: 1024 },
            { type: "video", url: "http://127.0.0.1:8188/view?filename=vid.mp4", duration: 5 },
            { type: "text", text: "生成的提示词文本" },
        ];

        const snapshot: TaskSnapshot = {
            jobId: "job-100",
            phase: "success",
            artifacts,
        };

        expect(snapshot.jobId).toBe("job-100");
        expect(snapshot.phase).toBe("success");
        expect(snapshot.artifacts).toHaveLength(3);
        expect(snapshot.artifacts?.[0].type).toBe("image");
        expect(snapshot.artifacts?.[2].type).toBe("text");
    });

    it("verifies TaskSubmissionParams and TaskResourceReference contracts", () => {
        const reference: TaskResourceReference = {
            id: "ref-1",
            type: "image",
            url: "http://example.com/ref.png",
            dataUrl: "data:image/png;base64,...",
            storageKey: "image:local-key",
            name: "ref_1.png",
        };

        const params: TaskSubmissionParams = {
            prompt: "a cinematic landscape",
            size: { width: 1280, height: 720, aspectRatio: "16:9" },
            seed: 42,
            count: 2,
            duration: 5,
            references: [reference],
            customParams: { steps: 20, cfg: 7.5 },
        };

        expect(params.prompt).toBe("a cinematic landscape");
        expect(params.size?.width).toBe(1280);
        expect(params.count).toBe(2);
        expect(params.references).toHaveLength(1);
        expect(params.references?.[0].type).toBe("image");
    });

    it("verifies WorkflowModelProfile discriminated union across protocols", () => {
        const comfyProfile: WorkflowModelProfile = {
            id: "comfy-model-1",
            name: "ComfyUI Local Turbo",
            capability: "image",
            protocol: "comfyui",
            category: "t2i",
            capabilityConfig: {
                version: 1,
                references: { maxImages: 1 },
                size: { parameter: "size", values: ["1024x1024"], default: "1024x1024", allowCustom: false },
            },
            slotMapping: { prompt: "CLIP Text Encode", seed: "KSampler" },
            workflowId: "t2i_workflow",
        };

        const restProfile: WorkflowModelProfile = {
            id: "rest-model-1",
            name: "External REST Generator",
            capability: "image",
            protocol: "http_rest",
            category: "t2i",
            capabilityConfig: {
                version: 1,
                references: { maxImages: 0 },
            },
            endpoint: "/v1/images/generations",
            method: "POST",
            fieldMapping: { prompt: "prompt", size: "size" },
        };

        function getProtocol(profile: WorkflowModelProfile): string {
            switch (profile.protocol) {
                case "comfyui":
                    return `comfyui:${Object.keys(profile.slotMapping).length}`;
                case "http_rest":
                    return `http_rest:${profile.endpoint}`;
            }
        }

        expect(getProtocol(comfyProfile)).toBe("comfyui:2");
        expect(getProtocol(restProfile)).toBe("http_rest:/v1/images/generations");
    });
});
