import { nanoid } from "nanoid";

import { localForageStorage } from "@/lib/localforage-storage";
import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useConfigStore, type ComfyWorkflowItem } from "@/stores/use-config-store";
import {
    COMMUNITY_BOARDS,
    COMMUNITY_CHANNELS,
    HOT_TOPICS,
    SERIES_COLLECTIONS,
    TAG_DIMENSIONS,
    createInitialCommunityPosts,
} from "./community-seed";
import type {
    CloneTemplateResult,
    CommunityComment,
    CommunityPost,
    CommunityQuery,
    CommunityRepository,
    NewPostDraft,
    ShowcaseAttachment,
    WorkflowValidationResult,
} from "./community-types";

export {
    COMMUNITY_BOARDS,
    COMMUNITY_CHANNELS,
    HOT_TOPICS,
    SERIES_COLLECTIONS,
    TAG_DIMENSIONS,
};

export interface CommunityStorageAdapter {
    getItem(key: string): Promise<string | null> | string | null;
    setItem(key: string, value: string): Promise<void> | void;
}

const COMMUNITY_STORAGE_KEY = "infinite-canvas:community_v2_state";

interface PersistedCommunitySnapshot {
    posts: CommunityPost[];
    likedIds: string[];
    bookmarkedIds: string[];
    verifiedIds: string[];
    installedIds: string[];
    votedOptionByPost: Record<string, string>;
}

export function validateStandardWorkflowJson(input: unknown): WorkflowValidationResult {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        return {
            valid: false,
            slots: [],
            error: "工作流 JSON 必须是节点 ID 映射对象（ComfyUI API 格式）。",
        };
    }

    const record = input as Record<string, unknown>;
    const entries = Object.entries(record);
    if (entries.length === 0) {
        return { valid: false, slots: [], error: "工作流 JSON 不能为空。" };
    }

    const slots: string[] = [];
    const seen = new Set<string>();

    for (const [nodeId, rawNode] of entries) {
        if (!rawNode || typeof rawNode !== "object" || Array.isArray(rawNode)) {
            return { valid: false, slots: [], error: `节点 ${nodeId} 格式无效。` };
        }
        const node = rawNode as Record<string, unknown>;
        if (typeof node.class_type !== "string" || !node.class_type.trim()) {
            return { valid: false, slots: [], error: `节点 ${nodeId} 缺少 ComfyUI class_type 字段。` };
        }
        const meta = node._meta;
        if (meta && typeof meta === "object" && !Array.isArray(meta)) {
            const title = (meta as Record<string, unknown>).title;
            if (typeof title === "string" && title.trim()) {
                const trimmed = title.trim();
                if (seen.has(trimmed)) {
                    return {
                        valid: false,
                        slots: [],
                        error: `检测到重复的 _meta.title 槽位标识「${trimmed}」，请保持唯一。`,
                    };
                }
                seen.add(trimmed);
                slots.push(trimmed);
            }
        }
    }

    if (slots.length === 0) {
        return {
            valid: false,
            slots: [],
            error: "未检测到任何 _meta.title 标准槽位（如 prompt、seed、width 等），请按工作流标准标注后再发布。",
        };
    }

    return { valid: true, slots, workflowJson: record };
}

export class LocalCommunityRepository implements CommunityRepository {
    private posts: CommunityPost[];
    private likedIds = new Set<string>();
    private bookmarkedIds = new Set<string>();
    private verifiedIds = new Set<string>();
    private installedIds = new Set<string>();
    private votedOptionByPost: Record<string, string> = {};
    private storage: CommunityStorageAdapter;
    private pendingPersist: Promise<void> = Promise.resolve();

    constructor(
        initialPosts: CommunityPost[] = createInitialCommunityPosts(),
        storage: CommunityStorageAdapter = localForageStorage,
    ) {
        this.storage = storage;
        this.posts = initialPosts.map((p) => ({
            ...p,
            comments: [...p.comments],
            pollOptions: p.pollOptions?.map((o) => ({ ...o })),
            workflowAsset: p.workflowAsset ? { ...p.workflowAsset } : undefined,
        }));
    }

    async hydrate(): Promise<void> {
        try {
            const raw = await this.storage.getItem(COMMUNITY_STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw) as Partial<PersistedCommunitySnapshot>;
            if (Array.isArray(parsed.posts) && parsed.posts.length > 0) {
                this.posts = parsed.posts;
            }
            if (Array.isArray(parsed.likedIds)) this.likedIds = new Set(parsed.likedIds);
            if (Array.isArray(parsed.bookmarkedIds)) this.bookmarkedIds = new Set(parsed.bookmarkedIds);
            if (Array.isArray(parsed.verifiedIds)) this.verifiedIds = new Set(parsed.verifiedIds);
            if (Array.isArray(parsed.installedIds)) this.installedIds = new Set(parsed.installedIds);
            if (parsed.votedOptionByPost && typeof parsed.votedOptionByPost === "object") {
                this.votedOptionByPost = { ...parsed.votedOptionByPost };
            }
        } catch {
            // Keep initial seed state if stored JSON is unreadable
        }
    }

    private schedulePersist(): void {
        const snapshot: PersistedCommunitySnapshot = {
            posts: this.posts,
            likedIds: [...this.likedIds],
            bookmarkedIds: [...this.bookmarkedIds],
            verifiedIds: [...this.verifiedIds],
            installedIds: [...this.installedIds],
            votedOptionByPost: { ...this.votedOptionByPost },
        };
        this.pendingPersist = this.pendingPersist
            .then(async () => {
                await this.storage.setItem(COMMUNITY_STORAGE_KEY, JSON.stringify(snapshot));
            })
            .catch(() => {});
    }

    async flushPersistence(): Promise<void> {
        await this.pendingPersist;
    }

    isLiked(postId: string): boolean {
        return this.likedIds.has(postId);
    }

    isBookmarked(postId: string): boolean {
        return this.bookmarkedIds.has(postId);
    }

    isVerified(postId: string): boolean {
        return this.verifiedIds.has(postId);
    }

    isInstalled(postId: string): boolean {
        return this.installedIds.has(postId);
    }

    getVotedOption(postId: string): string | undefined {
        return this.votedOptionByPost[postId];
    }

    listPosts(): CommunityPost[] {
        return this.posts;
    }

    getPost(postId: string): CommunityPost | undefined {
        return this.posts.find((p) => p.id === postId);
    }

    queryPosts(query: CommunityQuery): CommunityPost[] {
        const kw = query.keyword.trim().toLowerCase();
        const boardChannelMap = new Map(COMMUNITY_BOARDS.map((b) => [b.id, b.channel]));

        const filtered = this.posts.filter((post) => {
            if (query.channel !== "all" && boardChannelMap.get(post.board) !== query.channel) {
                return false;
            }
            if (query.board !== "all" && post.board !== query.board) {
                return false;
            }
            if (query.topic && !post.topics.includes(query.topic)) {
                return false;
            }
            if (query.series && post.series?.title !== query.series) {
                return false;
            }
            if (query.tags.length > 0) {
                const postAllTags = Object.values(post.tags).flat().filter(Boolean) as string[];
                if (!query.tags.every((tag) => postAllTags.includes(tag))) {
                    return false;
                }
            }
            if (query.sort === "unsolved" && !(post.kind === "qa" && post.qaStatus === "open")) {
                return false;
            }
            if (kw) {
                const haystack = [
                    post.title,
                    post.summary,
                    post.author.name,
                    post.series?.title ?? "",
                    ...post.topics,
                    ...(Object.values(post.tags).flat().filter(Boolean) as string[]),
                    ...(post.workflowAsset?.requiredNodes ?? []),
                ]
                    .join(" ")
                    .toLowerCase();
                if (!haystack.includes(kw)) {
                    return false;
                }
            }
            return true;
        });

        return [...filtered].sort((a, b) => {
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            if (query.sort === "forks") return b.forks - a.forks;
            if (query.sort === "latest") return 0;
            const scoreA = a.likes + a.bookmarks * 1.2 + a.comments.length * 8;
            const scoreB = b.likes + b.bookmarks * 1.2 + b.comments.length * 8;
            return scoreB - scoreA;
        });
    }

    createPost(draft: NewPostDraft): CommunityPost {
        let workflowAsset: CommunityPost["workflowAsset"];
        if (draft.workflowJsonText?.trim()) {
            let parsed: unknown;
            try {
                parsed = JSON.parse(draft.workflowJsonText);
            } catch {
                throw new Error("工作流 JSON 解析失败，请检查 JSON 语法以及 _meta.title 槽位配置。");
            }
            const validation = validateStandardWorkflowJson(parsed);
            if (!validation.valid || !validation.workflowJson) {
                throw new Error(validation.error ?? "工作流 JSON 缺少 _meta.title 槽位。");
            }
            workflowAsset = {
                category: draft.workflowCategory ?? "t2i",
                minVram: draft.minVram?.trim() || "12 GB",
                slots: validation.slots,
                requiredNodes: ["用户上传标准工作流"],
                requiredModels: ["按工作流内置权重"],
                verifiedRuns: 1,
                workflowJson: validation.workflowJson,
            };
        }

        let pollOptions: CommunityPost["pollOptions"];
        if (draft.pollOptionLabels && draft.pollOptionLabels.length > 0) {
            const cleanLabels = draft.pollOptionLabels.map((l) => l.trim()).filter(Boolean);
            if (cleanLabels.length < 2) {
                throw new Error("社区投票至少需要 2 个有效选项。");
            }
            pollOptions = cleanLabels.map((label, idx) => ({
                id: `opt-${nanoid(4)}-${idx}`,
                label,
                votes: 0,
            }));
        }

        const templateNodes: CommunityPost["templateNodes"] = draft.templatePayload
            ? draft.templatePayload.nodes.map((n) => ({
                  label: n.title || String(n.type),
                  type:
                      n.type === "text" ||
                      n.type === "image" ||
                      n.type === "video" ||
                      n.type === "audio" ||
                      n.type === "config"
                          ? n.type
                          : "plugin",
              }))
            : undefined;

        const resolvedKind = workflowAsset
            ? "workflow"
            : draft.templatePayload
              ? "template"
              : pollOptions
                ? "poll"
                : draft.kind;

        const newPost: CommunityPost = {
            id: `post-${nanoid(6)}`,
            board: draft.board,
            kind: resolvedKind,
            title: draft.title.trim(),
            summary: draft.summary.trim(),
            markdown: draft.markdown?.trim() || undefined,
            coverImageUrl: draft.coverImageUrl?.trim() || draft.afterImageUrl?.trim() || undefined,
            beforeImageUrl: draft.beforeImageUrl?.trim() || undefined,
            afterImageUrl: draft.afterImageUrl?.trim() || undefined,
            series: draft.seriesTitle?.trim()
                ? { title: draft.seriesTitle.trim(), part: "社区投稿" }
                : undefined,
            author: { name: "当前社区成员", badge: "创作者", avatarText: "我" },
            createdAt: "刚刚",
            coverGradient: "from-sky-500/20 via-indigo-500/10 to-purple-500/15",
            readingMinutes: draft.markdown ? Math.max(2, Math.ceil(draft.markdown.length / 400)) : undefined,
            tags: draft.tags,
            topics: draft.topics,
            workflowAsset,
            templateNodes,
            templatePayload: draft.templatePayload,
            pollOptions,
            qaStatus: resolvedKind === "qa" ? "open" : undefined,
            likes: 1,
            bookmarks: 0,
            forks: 0,
            comments: [],
        };
        this.posts = [newPost, ...this.posts];
        this.schedulePersist();
        return newPost;
    }

    addComment(postId: string, content: string, showcase?: ShowcaseAttachment): CommunityComment | undefined {
        const post = this.getPost(postId);
        const trimmed = content.trim();
        if (!post || !trimmed) return undefined;

        const comment: CommunityComment = {
            id: `c-${nanoid(6)}`,
            author: "当前社区成员",
            authorRole: "社区成员",
            createdAt: "刚刚",
            content: trimmed,
            showcaseAttachment: showcase,
        };
        post.comments = [...post.comments, comment];
        this.schedulePersist();
        return comment;
    }

    acceptAnswer(postId: string, commentId: string): boolean {
        const post = this.getPost(postId);
        if (!post || post.kind !== "qa") return false;
        const exists = post.comments.some((c) => c.id === commentId);
        if (!exists) return false;
        post.comments = post.comments.map((c) => ({
            ...c,
            isAcceptedAnswer: c.id === commentId,
        }));
        post.qaStatus = "solved";
        this.schedulePersist();
        return true;
    }

    toggleLike(postId: string): { liked: boolean; likes: number } {
        const post = this.getPost(postId);
        if (!post) return { liked: false, likes: 0 };
        const has = this.likedIds.has(postId);
        if (has) {
            this.likedIds.delete(postId);
            post.likes = Math.max(0, post.likes - 1);
        } else {
            this.likedIds.add(postId);
            post.likes += 1;
        }
        this.schedulePersist();
        return { liked: !has, likes: post.likes };
    }

    toggleBookmark(postId: string): { bookmarked: boolean; bookmarks: number } {
        const post = this.getPost(postId);
        if (!post) return { bookmarked: false, bookmarks: 0 };
        const has = this.bookmarkedIds.has(postId);
        if (has) {
            this.bookmarkedIds.delete(postId);
            post.bookmarks = Math.max(0, post.bookmarks - 1);
        } else {
            this.bookmarkedIds.add(postId);
            post.bookmarks += 1;
        }
        this.schedulePersist();
        return { bookmarked: !has, bookmarks: post.bookmarks };
    }

    verifyWorkflowRun(postId: string): { accepted: boolean; verifiedRuns: number } {
        const post = this.getPost(postId);
        if (!post?.workflowAsset) return { accepted: false, verifiedRuns: 0 };
        if (this.verifiedIds.has(postId)) {
            return { accepted: false, verifiedRuns: post.workflowAsset.verifiedRuns };
        }
        this.verifiedIds.add(postId);
        post.workflowAsset.verifiedRuns += 1;
        this.schedulePersist();
        return { accepted: true, verifiedRuns: post.workflowAsset.verifiedRuns };
    }

    votePoll(postId: string, optionId: string): { accepted: boolean } {
        const post = this.getPost(postId);
        if (!post?.pollOptions || this.votedOptionByPost[postId]) {
            return { accepted: false };
        }
        const target = post.pollOptions.find((o) => o.id === optionId);
        if (!target) return { accepted: false };
        this.votedOptionByPost[postId] = optionId;
        target.votes += 1;
        this.schedulePersist();
        return { accepted: true };
    }

    installWorkflow(postId: string): { installed: boolean; forks: number } {
        const post = this.getPost(postId);
        if (!post?.workflowAsset) return { installed: false, forks: 0 };
        const workflowItem: ComfyWorkflowItem = {
            id: nanoid(),
            name: post.title,
            category: post.workflowAsset.category,
            json: post.workflowAsset.workflowJson,
            createdAt: Date.now(),
            isBuiltin: false,
            description: post.summary,
        };
        useConfigStore.getState().saveWorkflowGlobally(workflowItem);
        this.installedIds.add(postId);
        post.forks += 1;
        this.schedulePersist();
        return { installed: true, forks: post.forks };
    }

    cloneCanvasTemplate(postId: string): CloneTemplateResult {
        const post = this.getPost(postId);
        if (!post?.templatePayload) {
            throw new Error("该帖子不包含可复刻的画布模板数据。");
        }
        const projectId = useCanvasStore.getState().importProject({
            title: post.templatePayload.title,
            nodes: post.templatePayload.nodes,
            connections: post.templatePayload.connections,
        });
        post.forks += 1;
        this.schedulePersist();
        return {
            projectId,
            requiredNodes: post.templatePayload.requiredNodes,
            requiredModels: post.templatePayload.requiredModels,
        };
    }
}
