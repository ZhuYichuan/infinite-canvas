import { beforeEach, describe, expect, it, vi } from "vitest";

const saveWorkflowGloballyMock = vi.fn();
const importProjectMock = vi.fn(() => "cloned-canvas-id-01");

vi.mock("@/stores/use-config-store", () => ({
    useConfigStore: {
        getState: () => ({
            saveWorkflowGlobally: saveWorkflowGloballyMock,
        }),
    },
}));

vi.mock("@/stores/canvas/use-canvas-store", () => ({
    useCanvasStore: {
        getState: () => ({
            importProject: importProjectMock,
        }),
    },
}));

import {
    COMMUNITY_BOARDS,
    COMMUNITY_CHANNELS,
    LocalCommunityRepository,
    validateStandardWorkflowJson,
} from "../community-repository";

describe("CommunityRepository seam", () => {
    beforeEach(() => {
        saveWorkflowGloballyMock.mockClear();
        importProjectMock.mockClear();
    });

    it("exposes 4 converged channels and 6 converged boards", () => {
        expect(COMMUNITY_CHANNELS.map((c) => c.id)).toEqual(["all", "visual", "llm", "exchange"]);
        expect(COMMUNITY_BOARDS.map((b) => b.id)).toEqual([
            "square",
            "workflows",
            "templates",
            "knowledge",
            "cross_plugins",
            "qa_events",
        ]);
    });

    it("validates standard ComfyUI workflow JSON _meta.title slots explicitly", () => {
        const missingSlot = validateStandardWorkflowJson({
            "1": { class_type: "KSampler", inputs: { steps: 20 } },
        });
        expect(missingSlot.valid).toBe(false);
        expect(missingSlot.error).toMatch(/_meta\.title/);

        const valid = validateStandardWorkflowJson({
            "1": { class_type: "CLIPTextEncode", inputs: { text: "cat" }, _meta: { title: "prompt" } },
            "2": { class_type: "KSampler", inputs: { seed: 42 }, _meta: { title: "seed" } },
        });
        expect(valid.valid).toBe(true);
        expect(valid.slots).toEqual(["prompt", "seed"]);
    });

    it("filters posts across channel, board, 6-axis tag intersections, topic, and series title search", () => {
        const repo = new LocalCommunityRepository();
        const llmKnowledge = repo.queryPosts({
            channel: "llm",
            board: "knowledge",
            tags: ["深度长文", "Qwen"],
            topic: "GGUF量化选型",
            keyword: "本地大模型部署",
            sort: "hot",
        });

        expect(llmKnowledge.length).toBeGreaterThan(0);
        expect(llmKnowledge.every((p) => p.board === "knowledge")).toBe(true);
    });

    it("guards workflow verification idempotency and single-vote polls", () => {
        const repo = new LocalCommunityRepository();
        const workflowPost = repo.listPosts().find((p) => p.workflowAsset);
        expect(workflowPost).toBeDefined();

        const initialRuns = workflowPost!.workflowAsset!.verifiedRuns;
        const firstVerify = repo.verifyWorkflowRun(workflowPost!.id);
        const duplicateVerify = repo.verifyWorkflowRun(workflowPost!.id);

        expect(firstVerify.accepted).toBe(true);
        expect(duplicateVerify.accepted).toBe(false);
        expect(repo.getPost(workflowPost!.id)!.workflowAsset!.verifiedRuns).toBe(initialRuns + 1);

        const pollPost = repo.listPosts().find((p) => p.pollOptions && p.pollOptions.length > 0);
        expect(pollPost).toBeDefined();
        const optId = pollPost!.pollOptions![0].id;
        const initialVotes = pollPost!.pollOptions![0].votes;

        expect(repo.votePoll(pollPost!.id, optId).accepted).toBe(true);
        expect(repo.votePoll(pollPost!.id, optId).accepted).toBe(false);
        expect(repo.getPost(pollPost!.id)!.pollOptions![0].votes).toBe(initialVotes + 1);
    });

    it("installs standardized workflows into useConfigStore and clones Canvas Templates into useCanvasStore", () => {
        const repo = new LocalCommunityRepository();
        const workflowPost = repo.listPosts().find((p) => p.workflowAsset)!;
        const initialForks = workflowPost.forks;

        repo.installWorkflow(workflowPost.id);
        expect(saveWorkflowGloballyMock).toHaveBeenCalledTimes(1);
        expect(repo.getPost(workflowPost.id)!.forks).toBe(initialForks + 1);

        const templatePost = repo.listPosts().find((p) => p.templatePayload)!;
        const result = repo.cloneCanvasTemplate(templatePost.id);
        expect(importProjectMock).toHaveBeenCalledTimes(1);
        expect(result.projectId).toBe("cloned-canvas-id-01");
        expect(result.requiredNodes).toEqual(templatePost.templatePayload?.requiredNodes ?? []);
    });

    it("rejects publishing non-standard workflow JSON and allows publishing valid workflow posts", () => {
        const repo = new LocalCommunityRepository();

        expect(() =>
            repo.createPost({
                board: "workflows",
                kind: "workflow",
                title: "未标注工作流",
                summary: "缺少 _meta.title",
                tags: { format: ["ComfyUI工作流"] },
                topics: [],
                workflowJsonText: JSON.stringify({ "1": { class_type: "KSampler", inputs: {} } }),
            }),
        ).toThrow(/_meta\.title/);

        const created = repo.createPost({
            board: "workflows",
            kind: "workflow",
            title: "标准测试工作流",
            summary: "带 prompt 槽位",
            tags: { format: ["ComfyUI工作流"] },
            topics: ["测试"],
            workflowJsonText: JSON.stringify({
                "1": { class_type: "CLIPTextEncode", inputs: { text: "" }, _meta: { title: "prompt" } },
            }),
            workflowCategory: "t2i",
            minVram: "8 GB",
        });

        expect(created.workflowAsset?.slots).toEqual(["prompt"]);
        expect(repo.getPost(created.id)).toBeDefined();
    });
});
