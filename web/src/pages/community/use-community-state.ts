import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App } from "antd";

import {
    COMMUNITY_BOARDS,
    LocalCommunityRepository,
} from "./community-repository";
import type {
    CommunityBoardId,
    CommunityChannelId,
    CommunitySortMode,
    NewPostDraft,
    ShowcaseAttachment,
} from "./community-types";

export type CommunityViewMode = "gallery" | "list";

function shouldPreferListLayout(channel: CommunityChannelId, board: CommunityBoardId | "all"): boolean {
    if (board !== "all") {
        return Boolean(COMMUNITY_BOARDS.find((b) => b.id === board)?.preferListLayout);
    }
    return channel === "llm" || channel === "exchange";
}

export function useCommunityState(repository?: LocalCommunityRepository) {
    const { message } = App.useApp();
    const navigate = useNavigate();
    const repo = useMemo(() => repository ?? new LocalCommunityRepository(), [repository]);

    const [version, setVersion] = useState(0);
    const [activeChannel, setActiveChannel] = useState<CommunityChannelId>("all");
    const [activeBoard, setActiveBoard] = useState<CommunityBoardId | "all">("all");
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
    const [selectedSeries, setSelectedSeries] = useState<string | null>(null);
    const [searchKeyword, setSearchKeyword] = useState("");
    const [sortMode, setSortMode] = useState<CommunitySortMode>("hot");
    const [manualViewMode, setManualViewMode] = useState<CommunityViewMode | null>(null);

    const [activePostId, setActivePostId] = useState<string | null>(null);
    const [composerOpen, setComposerOpen] = useState(false);
    const [creatorTarget, setCreatorTarget] = useState<string | null>(null);

    const bump = () => setVersion((v) => v + 1);

    useEffect(() => {
        let mounted = true;
        void repo.hydrate().then(() => {
            if (mounted) bump();
        });
        return () => {
            mounted = false;
        };
    }, [repo]);

    const likedIds = useMemo(() => {
        void version;
        return new Set(repo.listPosts().filter((p) => repo.isLiked(p.id)).map((p) => p.id));
    }, [repo, version]);

    const bookmarkedIds = useMemo(() => {
        void version;
        return new Set(repo.listPosts().filter((p) => repo.isBookmarked(p.id)).map((p) => p.id));
    }, [repo, version]);

    const verifiedIds = useMemo(() => {
        void version;
        return new Set(repo.listPosts().filter((p) => repo.isVerified(p.id)).map((p) => p.id));
    }, [repo, version]);

    const installedIds = useMemo(() => {
        void version;
        return new Set(repo.listPosts().filter((p) => repo.isInstalled(p.id)).map((p) => p.id));
    }, [repo, version]);

    const votedOptionByPost = useMemo(() => {
        void version;
        const map: Record<string, string> = {};
        for (const post of repo.listPosts()) {
            const opt = repo.getVotedOption(post.id);
            if (opt) map[post.id] = opt;
        }
        return map;
    }, [repo, version]);

    const visibleBoards = useMemo(() => {
        if (activeChannel === "all") return COMMUNITY_BOARDS;
        return COMMUNITY_BOARDS.filter((b) => b.channel === activeChannel);
    }, [activeChannel]);

    const posts = useMemo(() => {
        void version;
        return repo.listPosts();
    }, [repo, version]);

    const filteredPosts = useMemo(() => {
        void version;
        return repo.queryPosts({
            channel: activeChannel,
            board: activeBoard,
            tags: selectedTags,
            topic: selectedTopic,
            series: selectedSeries,
            keyword: searchKeyword,
            sort: sortMode,
        });
    }, [repo, version, activeChannel, activeBoard, selectedTags, selectedTopic, selectedSeries, searchKeyword, sortMode]);

    const activePost = useMemo(() => {
        if (!activePostId) return null;
        return posts.find((p) => p.id === activePostId) ?? null;
    }, [posts, activePostId]);

    const viewMode: CommunityViewMode =
        manualViewMode ?? (shouldPreferListLayout(activeChannel, activeBoard) ? "list" : "gallery");

    const selectChannel = (channel: CommunityChannelId) => {
        setActiveChannel(channel);
        setManualViewMode(null);
        if (channel !== "all" && activeBoard !== "all") {
            const meta = COMMUNITY_BOARDS.find((b) => b.id === activeBoard);
            if (meta && meta.channel !== channel) {
                setActiveBoard("all");
            }
        }
    };

    const selectBoard = (board: CommunityBoardId | "all") => {
        setActiveBoard(board);
        setManualViewMode(null);
    };

    const toggleTag = (tag: string) => {
        setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
    };

    const toggleTopic = (topic: string) => {
        setSelectedTopic((prev) => (prev === topic ? null : topic));
    };

    const toggleSeries = (seriesTitle: string) => {
        setSelectedSeries((prev) => (prev === seriesTitle ? null : seriesTitle));
    };

    const clearAllFilters = () => {
        setActiveChannel("all");
        setActiveBoard("all");
        setSelectedTags([]);
        setSelectedTopic(null);
        setSelectedSeries(null);
        setSearchKeyword("");
        setSortMode("hot");
        setManualViewMode(null);
    };

    const toggleLike = (postId: string) => {
        repo.toggleLike(postId);
        bump();
    };

    const toggleBookmark = (postId: string) => {
        const res = repo.toggleBookmark(postId);
        bump();
        message.success(res.bookmarked ? "已加入本地收藏夹" : "已取消收藏");
    };

    const markVerifiedRun = (postId: string) => {
        const res = repo.verifyWorkflowRun(postId);
        if (!res.accepted) {
            message.info("你已经打卡过跑通验证了");
            return;
        }
        bump();
        message.success("已记录：在你的环境验证跑通 ✅");
    };

    const votePoll = (postId: string, optionId: string) => {
        const res = repo.votePoll(postId, optionId);
        if (!res.accepted) {
            message.info("每个投票贴限投一票");
            return;
        }
        bump();
        message.success("投票成功");
    };

    const installWorkflow = (postId: string) => {
        const post = repo.getPost(postId);
        if (!post) return;
        const res = repo.installWorkflow(postId);
        if (!res.installed) return;
        bump();
        message.success(`「${post.title}」已安装到本地画布工作流库！`);
    };

    const cloneTemplate = (postId: string) => {
        const result = repo.cloneCanvasTemplate(postId);
        bump();
        const deps = [...result.requiredNodes, ...result.requiredModels].filter(Boolean);
        message.success(
            deps.length > 0
                ? `已复刻画布模板！所需依赖：${deps.join("、")}`
                : "已复刻画布模板并打开项目！",
        );
        navigate(`/canvas/${result.projectId}`);
    };

    const addComment = (
        postId: string,
        content: string,
        showcaseInput?: boolean | Partial<ShowcaseAttachment>,
    ) => {
        const defaultImg = "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=600&q=80";
        const showcase: ShowcaseAttachment | undefined =
            showcaseInput === true
                ? {
                      imageUrl: defaultImg,
                      caption: "我的交作业返图",
                      paramsSummary: "本地测试复现 · 1344×768",
                  }
                : showcaseInput && typeof showcaseInput === "object"
                  ? {
                        imageUrl: showcaseInput.imageUrl?.trim() || defaultImg,
                        caption: showcaseInput.caption?.trim() || "我的交作业返图",
                        paramsSummary: showcaseInput.paramsSummary?.trim() || undefined,
                    }
                  : undefined;
        const created = repo.addComment(postId, content, showcase);
        if (!created) return;
        bump();
        message.success(showcase ? "返图作业已发布到评论区" : "评论已发布");
    };

    const acceptAnswer = (postId: string, commentId: string) => {
        if (!repo.acceptAnswer(postId, commentId)) return;
        bump();
        message.success("已采纳为最佳答案");
    };

    const createPost = (draft: NewPostDraft) => {
        const created = repo.createPost(draft);
        bump();
        setActivePostId(created.id);
        setComposerOpen(false);
        message.success("新内容已发布到社区");
        return created;
    };

    return {
        posts,
        filteredPosts,
        visibleBoards,
        activeChannel,
        setActiveChannel: selectChannel,
        activeBoard,
        setActiveBoard: selectBoard,
        selectedTags,
        toggleTag,
        selectedTopic,
        toggleTopic,
        selectedSeries,
        toggleSeries,
        searchKeyword,
        setSearchKeyword,
        sortMode,
        setSortMode,
        viewMode,
        setManualViewMode,
        clearAllFilters,
        likedIds,
        toggleLike,
        bookmarkedIds,
        toggleBookmark,
        verifiedIds,
        markVerifiedRun,
        installedIds,
        installWorkflow,
        cloneTemplate,
        votedOptionByPost,
        votePoll,
        addComment,
        acceptAnswer,
        createPost,
        activePost,
        activePostId,
        setActivePostId,
        composerOpen,
        setComposerOpen,
        creatorTarget,
        setCreatorTarget,
    };
}

export type CommunityState = ReturnType<typeof useCommunityState>;
