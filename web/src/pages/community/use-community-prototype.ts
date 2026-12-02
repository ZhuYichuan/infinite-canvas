import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App } from "antd";
import { nanoid } from "nanoid";

import { useConfigStore, type ComfyWorkflowItem } from "@/stores/use-config-store";
import {
    COMMUNITY_BOARDS,
    INITIAL_PROTOTYPE_POSTS,
    type CommunityBoardId,
    type CommunityComment,
    type CommunityPost,
    type CommunityPostKind,
    type CommunityTrackId,
    type TagDimensionKey,
} from "./prototype-data";

export type CommunitySortMode = "hot" | "latest" | "forks" | "unsolved";

export interface NewPostDraft {
    board: CommunityBoardId;
    kind: CommunityPostKind;
    title: string;
    summary: string;
    markdown?: string;
    tags: Partial<Record<TagDimensionKey, string[]>>;
    topics: string[];
}

export function useCommunityPrototype() {
    const { message } = App.useApp();
    const navigate = useNavigate();

    const [posts, setPosts] = useState<CommunityPost[]>(INITIAL_PROTOTYPE_POSTS);
    const [activeTrack, setActiveTrack] = useState<CommunityTrackId>("all");
    const [activeBoard, setActiveBoard] = useState<CommunityBoardId | "all">("all");
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
    const [searchKeyword, setSearchKeyword] = useState("");
    const [sortMode, setSortMode] = useState<CommunitySortMode>("hot");

    const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set());
    const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => new Set());
    const [verifiedIds, setVerifiedIds] = useState<Set<string>>(() => new Set());
    const [installedIds, setInstalledIds] = useState<Set<string>>(() => new Set());
    const [votedOptionByPost, setVotedOptionByPost] = useState<Record<string, string>>({});

    const [activePostId, setActivePostId] = useState<string | null>(INITIAL_PROTOTYPE_POSTS[0]?.id ?? null);
    const [composerOpen, setComposerOpen] = useState(false);

    const visibleBoards = useMemo(() => {
        if (activeTrack === "all") return COMMUNITY_BOARDS;
        return COMMUNITY_BOARDS.filter((b) => b.track === activeTrack);
    }, [activeTrack]);

    const filteredPosts = useMemo(() => {
        const kw = searchKeyword.trim().toLowerCase();
        const boardTrackMap = new Map(COMMUNITY_BOARDS.map((b) => [b.id, b.track]));

        const list = posts.filter((post) => {
            if (activeTrack !== "all" && boardTrackMap.get(post.board) !== activeTrack) {
                return false;
            }
            if (activeBoard !== "all" && post.board !== activeBoard) {
                return false;
            }
            if (selectedTopic && !post.topics.includes(selectedTopic)) {
                return false;
            }
            if (selectedTags.length > 0) {
                const postAllTags = Object.values(post.tags).flat().filter(Boolean) as string[];
                const matchesAll = selectedTags.every((tag) => postAllTags.includes(tag));
                if (!matchesAll) return false;
            }
            if (sortMode === "unsolved" && !(post.kind === "qa" && post.qaStatus === "open")) {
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
                if (!haystack.includes(kw)) return false;
            }
            return true;
        });

        return [...list].sort((a, b) => {
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            if (sortMode === "forks") return b.forks - a.forks;
            if (sortMode === "latest") return 0;
            return b.likes + b.bookmarks * 1.2 + b.comments.length * 8 - (a.likes + a.bookmarks * 1.2 + a.comments.length * 8);
        });
    }, [posts, activeTrack, activeBoard, selectedTopic, selectedTags, sortMode, searchKeyword]);

    const activePost = useMemo(
        () => posts.find((p) => p.id === activePostId) ?? filteredPosts[0] ?? null,
        [posts, activePostId, filteredPosts],
    );

    const handleSelectTrack = (track: CommunityTrackId) => {
        setActiveTrack(track);
        if (track !== "all" && activeBoard !== "all") {
            const meta = COMMUNITY_BOARDS.find((b) => b.id === activeBoard);
            if (meta && meta.track !== track) {
                setActiveBoard("all");
            }
        }
    };

    const toggleTag = (tag: string) => {
        setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
    };

    const toggleTopic = (topic: string) => {
        setSelectedTopic((prev) => (prev === topic ? null : topic));
    };

    const clearAllFilters = () => {
        setActiveTrack("all");
        setActiveBoard("all");
        setSelectedTags([]);
        setSelectedTopic(null);
        setSearchKeyword("");
        setSortMode("hot");
    };

    const toggleLike = (postId: string) => {
        const has = likedIds.has(postId);
        setLikedIds((prev) => {
            const next = new Set(prev);
            if (has) next.delete(postId);
            else next.add(postId);
            return next;
        });
        setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, likes: Math.max(0, p.likes + (has ? -1 : 1)) } : p)),
        );
    };

    const toggleBookmark = (postId: string) => {
        const has = bookmarkedIds.has(postId);
        setBookmarkedIds((prev) => {
            const next = new Set(prev);
            if (has) next.delete(postId);
            else next.add(postId);
            return next;
        });
        setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, bookmarks: Math.max(0, p.bookmarks + (has ? -1 : 1)) } : p)),
        );
        message.success(has ? "已取消收藏" : "已加入本地原型收藏夹");
    };

    const markVerifiedRun = (postId: string) => {
        if (verifiedIds.has(postId)) {
            message.info("你已经打卡过跑通验证了");
            return;
        }
        setVerifiedIds((prev) => new Set([...prev, postId]));
        setPosts((prev) =>
            prev.map((p) =>
                p.id === postId && p.workflowAsset
                    ? { ...p, workflowAsset: { ...p.workflowAsset, verifiedRuns: p.workflowAsset.verifiedRuns + 1 } }
                    : p,
            ),
        );
        message.success("已记录：在你的环境验证跑通 ✅");
    };

    const votePoll = (postId: string, optionId: string) => {
        if (votedOptionByPost[postId]) {
            message.info("原型中每个投票贴限投一票");
            return;
        }
        setVotedOptionByPost((prev) => ({ ...prev, [postId]: optionId }));
        setPosts((prev) =>
            prev.map((p) =>
                p.id === postId && p.pollOptions
                    ? {
                          ...p,
                          pollOptions: p.pollOptions.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o)),
                      }
                    : p,
            ),
        );
        message.success("投票成功");
    };

    const installToCanvas = (post: CommunityPost) => {
        if (post.workflowAsset) {
            const item: ComfyWorkflowItem = {
                id: nanoid(),
                name: post.title,
                category: post.workflowAsset.category,
                json: post.workflowAsset.workflowJson,
                createdAt: Date.now(),
                isBuiltin: false,
                description: post.summary,
            };
            useConfigStore.getState().saveWorkflowGlobally(item);
            setInstalledIds((prev) => new Set([...prev, post.id]));
            setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, forks: p.forks + 1 } : p)));
            message.success(`「${post.title}」已安装到本地画布工作流库！`);
            return;
        }
        setInstalledIds((prev) => new Set([...prev, post.id]));
        setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, forks: p.forks + 1 } : p)));
        message.success(`原型操作：已将模板「${post.title}」加入复刻队列`);
    };

    const inspectInStudio = (post: CommunityPost) => {
        if (!post.workflowAsset) return;
        navigate("/community/studio", {
            state: {
                workflowJson: post.workflowAsset.workflowJson,
                name: post.title,
            },
        });
    };

    const addComment = (postId: string, content: string, withShowcase?: boolean) => {
        const trimmed = content.trim();
        if (!trimmed) return;
        const comment: CommunityComment = {
            id: `c-${nanoid(6)}`,
            author: "当前体验用户",
            authorRole: "社区成员",
            createdAt: "刚刚",
            content: trimmed,
            showcaseAttachment: withShowcase
                ? {
                      imageUrl: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=600&q=80",
                      caption: "我的交作业返图（原型演示）",
                      paramsSummary: "本地测试复现 · 1344×768",
                  }
                : undefined,
        };
        setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, comment] } : p)),
        );
        message.success(withShowcase ? "返图作业已发布到评论区" : "评论已发布");
    };

    const createPost = (draft: NewPostDraft) => {
        const newPost: CommunityPost = {
            id: `post-${nanoid(6)}`,
            board: draft.board,
            kind: draft.kind,
            title: draft.title.trim(),
            summary: draft.summary.trim(),
            markdown: draft.markdown?.trim() || undefined,
            author: { name: "当前体验用户", badge: "原型体验者", avatarText: "我" },
            createdAt: "刚刚",
            coverGradient: "from-sky-500/20 via-indigo-500/10 to-purple-500/15",
            readingMinutes: draft.markdown ? Math.max(2, Math.ceil(draft.markdown.length / 400)) : undefined,
            tags: draft.tags,
            topics: draft.topics,
            qaStatus: draft.kind === "qa" ? "open" : undefined,
            likes: 1,
            bookmarks: 0,
            forks: 0,
            comments: [],
        };
        setPosts((prev) => [newPost, ...prev]);
        setActivePostId(newPost.id);
        setComposerOpen(false);
        message.success("新内容已发布到当前原型（仅内存演示）");
    };

    return {
        posts,
        filteredPosts,
        visibleBoards,
        activeTrack,
        setActiveTrack: handleSelectTrack,
        activeBoard,
        setActiveBoard,
        selectedTags,
        toggleTag,
        selectedTopic,
        toggleTopic,
        searchKeyword,
        setSearchKeyword,
        sortMode,
        setSortMode,
        clearAllFilters,
        likedIds,
        toggleLike,
        bookmarkedIds,
        toggleBookmark,
        verifiedIds,
        markVerifiedRun,
        installedIds,
        installToCanvas,
        inspectInStudio,
        votedOptionByPost,
        votePoll,
        addComment,
        createPost,
        activePost,
        setActivePostId,
        composerOpen,
        setComposerOpen,
    };
}

export type CommunityPrototypeState = ReturnType<typeof useCommunityPrototype>;
