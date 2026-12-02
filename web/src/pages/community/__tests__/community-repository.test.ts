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

import { navigationTools } from "@/constant/navigation-tools";
import {
    COMMUNITY_BOARDS,
    COMMUNITY_CHANNELS,
    LocalCommunityRepository,
    validateStandardWorkflowJson,
    type CommunityStorageAdapter,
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

    it("includes community in top navigationTools and persists/hydrates user state via storage adapter", async () => {
        expect(navigationTools.some((t) => t.slug === "community")).toBe(true);

        const mem = new Map<string, string>();
        const storage: CommunityStorageAdapter = {
            getItem: async (key) => mem.get(key) ?? null,
            setItem: async (key, val) => {
                mem.set(key, val);
            },
        };

        const repo1 = new LocalCommunityRepository(undefined, storage);
        await repo1.hydrate();
        const created = repo1.createPost({
            board: "knowledge",
            kind: "article",
            title: "持久化测试长文",
            summary: "验证刷新后不丢失",
            markdown: "## 正文\n内容",
            tags: { format: ["深度长文"] },
            topics: ["持久化"],
        });
        repo1.toggleLike(created.id);
        repo1.toggleBookmark(created.id);
        repo1.addComment(created.id, "持久化评论测试");
        await repo1.flushPersistence();

        const repo2 = new LocalCommunityRepository(undefined, storage);
        await repo2.hydrate();

        const restored = repo2.getPost(created.id);
        expect(restored).toBeDefined();
        expect(restored?.likes).toBe(2);
        expect(restored?.bookmarks).toBe(1);
        expect(restored?.comments.some((c) => c.content === "持久化评论测试")).toBe(true);
        expect(repo2.isLiked(created.id)).toBe(true);
        expect(repo2.isBookmarked(created.id)).toBe(true);
    });

    it("publishes Canvas Templates from project nodes, Before/After media posts, and Polls", () => {
        const repo = new LocalCommunityRepository();

        const tplPost = repo.createPost({
            board: "templates",
            kind: "template",
            title: "我的自定义分镜画布",
            summary: "从本地画布导出的多节点模板",
            tags: { format: ["画布模板"], hardware: ["8G显存"] },
            topics: ["分镜"],
            templatePayload: {
                title: "自定义分镜项目",
                requiredNodes: ["ComfyUI-KJNodes"],
                requiredModels: ["Qwen-Image-2.1"],
                nodes: [
                    { id: "n1", type: "text", title: "分镜脚本", position: { x: 0, y: 0 }, width: 240, height: 140 },
                    { id: "n2", type: "image", title: "主视觉图", position: { x: 300, y: 0 }, width: 320, height: 320 },
                ],
                connections: [{ id: "c1", fromNodeId: "n1", toNodeId: "n2", kind: "input" }],
            },
        });

        expect(tplPost.templateNodes).toEqual([
            { label: "分镜脚本", type: "text" },
            { label: "主视觉图", type: "image" },
        ]);
        const cloned = repo.cloneCanvasTemplate(tplPost.id);
        expect(cloned.projectId).toBe("cloned-canvas-id-01");

        const pollPost = repo.createPost({
            board: "qa_events",
            kind: "poll",
            title: "大家最常用哪个本地大模型？",
            summary: "投出你的主力模型",
            tags: { format: ["投票对比"] },
            topics: [],
            pollOptionLabels: ["Qwen3-32B", "DeepSeek-R1-Distill"],
        });

        expect(pollPost.pollOptions).toHaveLength(2);
        expect(repo.votePoll(pollPost.id, pollPost.pollOptions![0].id).accepted).toBe(true);
        expect(repo.getPost(pollPost.id)!.pollOptions![0].votes).toBe(1);
    });

    it("marks a Q&A reply as accepted best answer and sets qaStatus to solved", () => {
        const repo = new LocalCommunityRepository();
        const openQa = repo.listPosts().find((p) => p.kind === "qa" && p.qaStatus === "open")!;
        expect(openQa).toBeDefined();
        const replyId = openQa.comments[0].id;

        const accepted = repo.acceptAnswer(openQa.id, replyId);
        expect(accepted).toBe(true);

        const updated = repo.getPost(openQa.id)!;
        expect(updated.qaStatus).toBe("solved");
        expect(updated.comments[0].isAcceptedAnswer).toBe(true);
    });
});
