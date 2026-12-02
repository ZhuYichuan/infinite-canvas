import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Drawer, Empty, Input, Select, Tag } from "antd";
import {
    BookOpen,
    Clock,
    Cpu,
    FileText,
    Flame,
    GitFork,
    Hash,
    Heart,
    Layers,
    ListFilter,
    MessageSquare,
    PencilLine,
    Search,
    Vote,
    Wrench,
    X,
} from "lucide-react";

import {
    COMMUNITY_BOARDS,
    HOT_TOPICS,
    SERIES_COLLECTIONS,
    TAG_DIMENSIONS,
    type CommunityBoardId,
    type CommunityPost,
    type CommunityPostKind,
    type CommunityTrackId,
    type TagDimensionKey,
} from "../prototype-data";
import type { CommunityPrototypeState, CommunitySortMode } from "../use-community-prototype";
import { PrototypePostDetail } from "../components/prototype-post-detail";

const KIND_LABELS: Record<CommunityPostKind, string> = {
    showcase: "作品",
    workflow: "工作流",
    template: "模板",
    article: "长文",
    plugin: "插件",
    qa: "问答",
    poll: "投票",
};

const KIND_ICONS: Record<CommunityPostKind, typeof FileText> = {
    showcase: Flame,
    workflow: Cpu,
    template: Layers,
    article: FileText,
    plugin: Wrench,
    qa: MessageSquare,
    poll: Vote,
};

const SORT_OPTIONS: Array<{ value: CommunitySortMode; label: string }> = [
    { value: "hot", label: "热门讨论" },
    { value: "latest", label: "最新发布" },
    { value: "forks", label: "复刻最多" },
    { value: "unsolved", label: "待解答求助" },
];

const TRACK_LABELS: Record<Exclude<CommunityTrackId, "all">, string> = {
    visual: "视觉与画布",
    llm: "AI 与大模型",
    exchange: "问答与活动",
};

export function VariantCWorkspace({ state }: { state: CommunityPrototypeState }) {
    const [activeDim, setActiveDim] = useState<TagDimensionKey>("format");
    const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

    const hasFilter =
        state.activeTrack !== "all" ||
        state.activeBoard !== "all" ||
        state.selectedTags.length > 0 ||
        !!state.selectedTopic ||
        !!state.searchKeyword.trim() ||
        state.sortMode !== "hot";

    const openPost = (postId: string) => {
        state.setActivePostId(postId);
        if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
            setMobileDetailOpen(true);
        }
    };

    const selectBoard = (board: CommunityBoardId | "all") => {
        if (board === "all") {
            state.setActiveBoard("all");
            return;
        }
        const meta = COMMUNITY_BOARDS.find((b) => b.id === board);
        if (meta) state.setActiveTrack(meta.track);
        state.setActiveBoard(board);
    };

    const activeDimTags = TAG_DIMENSIONS.find((d) => d.key === activeDim)?.tags ?? [];

    return (
        <div className="flex h-full overflow-hidden bg-white text-stone-800 dark:bg-stone-950 dark:text-stone-200">
            {/* 左栏：板块 / 专栏 / 热门话题 */}
            <aside className="hidden w-52 shrink-0 flex-col overflow-y-auto border-r border-stone-200 bg-stone-50/60 p-3 pb-20 sm:flex lg:w-56 dark:border-stone-800 dark:bg-stone-900/40">
                <Button type="primary" block icon={<PencilLine className="size-3.5" />} onClick={() => state.setComposerOpen(true)}>
                    发布新帖 · 写知识
                </Button>
                <Link to="/community/studio" className="mt-2">
                    <Button block icon={<Wrench className="size-3.5" />}>
                        工作流适配工坊
                    </Button>
                </Link>

                <nav className="mt-4 space-y-3">
                    <button
                        type="button"
                        onClick={() => {
                            state.setActiveTrack("all");
                            state.setActiveBoard("all");
                        }}
                        className={`w-full rounded-md px-2.5 py-1.5 text-left text-xs font-semibold transition cursor-pointer ${
                            state.activeTrack === "all" && state.activeBoard === "all"
                                ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                                : "hover:bg-black/5 dark:hover:bg-white/10"
                        }`}
                    >
                        全部内容
                    </button>

                    {(Object.keys(TRACK_LABELS) as Array<Exclude<CommunityTrackId, "all">>).map((track) => (
                        <div key={track} className="space-y-0.5">
                            <button
                                type="button"
                                onClick={() => state.setActiveTrack(track)}
                                className={`w-full px-2.5 py-1 text-left text-[11px] font-bold uppercase tracking-wide transition cursor-pointer ${
                                    state.activeTrack === track
                                        ? "text-stone-900 dark:text-stone-100"
                                        : "text-stone-400 hover:text-stone-700 dark:hover:text-stone-300"
                                }`}
                            >
                                {TRACK_LABELS[track]}
                            </button>
                            {COMMUNITY_BOARDS.filter((b) => b.track === track).map((board) => {
                                const active = state.activeBoard === board.id;
                                return (
                                    <button
                                        key={board.id}
                                        type="button"
                                        title={board.description}
                                        onClick={() => selectBoard(board.id)}
                                        className={`flex w-full items-center justify-between gap-1 rounded-md px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                                            active
                                                ? "bg-stone-200/80 font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100"
                                                : "text-stone-600 hover:bg-black/5 dark:text-stone-400 dark:hover:bg-white/10"
                                        }`}
                                    >
                                        <span className="truncate">{board.shortLabel}</span>
                                        {board.badge && <span className="shrink-0 text-[10px] text-blue-500">{board.badge}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    ))}

                    <div className="space-y-1 border-t border-stone-200 pt-3 dark:border-stone-800">
                        <div className="flex items-center gap-1 px-2.5 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                            <BookOpen className="size-3" />
                            系列专栏
                        </div>
                        {SERIES_COLLECTIONS.map((series) => (
                            <button
                                key={series.id}
                                type="button"
                                onClick={() => state.setSearchKeyword(series.title)}
                                className="w-full rounded-md px-2.5 py-1.5 text-left text-xs text-stone-600 transition hover:bg-black/5 dark:text-stone-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                                <span className="line-clamp-1">{series.title}</span>
                                <span className="text-[10px] text-stone-400">{series.count} 篇</span>
                            </button>
                        ))}
                    </div>

                    <div className="space-y-1.5 border-t border-stone-200 pt-3 dark:border-stone-800">
                        <div className="flex items-center gap-1 px-2.5 text-[11px] font-bold uppercase tracking-wide text-stone-400">
                            <Hash className="size-3" />
                            热门话题
                        </div>
                        <div className="flex flex-wrap gap-1 px-1.5">
                            {HOT_TOPICS.map((topic) => (
                                <button
                                    key={topic}
                                    type="button"
                                    onClick={() => state.toggleTopic(topic)}
                                    className={`rounded px-1.5 py-0.5 text-[11px] transition cursor-pointer ${
                                        state.selectedTopic === topic
                                            ? "bg-blue-100 font-medium text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                                            : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:hover:bg-stone-700"
                                    }`}
                                >
                                    #{topic}
                                </button>
                            ))}
                        </div>
                    </div>
                </nav>
            </aside>

            {/* 中栏：帖子列表 */}
            <section className="flex w-full shrink-0 flex-col overflow-hidden border-r border-stone-200 dark:border-stone-800 md:w-88 lg:w-96">
                <div className="sticky top-0 z-10 space-y-2 border-b border-stone-200 bg-white/95 p-3 backdrop-blur dark:border-stone-800 dark:bg-stone-950/95">
                    <div className="flex items-center gap-2">
                        <Input
                            size="small"
                            allowClear
                            prefix={<Search className="size-3.5 text-stone-400" />}
                            placeholder="搜索标题、槽位、作者…"
                            value={state.searchKeyword}
                            onChange={(e) => state.setSearchKeyword(e.target.value)}
                        />
                        <Select
                            size="small"
                            className="w-28 shrink-0"
                            value={state.sortMode}
                            options={SORT_OPTIONS}
                            onChange={(value) => state.setSortMode(value)}
                        />
                    </div>

                    <div className="hide-scrollbar flex items-center gap-1.5 overflow-x-auto text-[11px]">
                        {TAG_DIMENSIONS.map((dim) => (
                            <button
                                key={dim.key}
                                type="button"
                                onClick={() => setActiveDim(dim.key)}
                                className={`shrink-0 rounded px-1.5 py-0.5 font-medium transition cursor-pointer ${
                                    activeDim === dim.key
                                        ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                                        : "text-stone-500 hover:bg-black/5 dark:hover:bg-white/10"
                                }`}
                            >
                                {dim.label}
                            </button>
                        ))}
                        {hasFilter && (
                            <button
                                type="button"
                                onClick={state.clearAllFilters}
                                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-stone-500 transition hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                            >
                                <X className="size-3" />
                                重置
                            </button>
                        )}
                    </div>

                    <div className="hide-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                        {activeDimTags.map((tag) => {
                            const active = state.selectedTags.includes(tag);
                            return (
                                <button
                                    key={tag}
                                    type="button"
                                    onClick={() => state.toggleTag(tag)}
                                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] transition cursor-pointer ${
                                        active
                                            ? "border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900"
                                            : "border-stone-200 text-stone-600 hover:border-stone-400 dark:border-stone-700 dark:text-stone-400 dark:hover:border-stone-500"
                                    }`}
                                >
                                    {tag}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto pb-20">
                    {state.filteredPosts.length === 0 ? (
                        <Empty description="没有符合条件的帖子" className="py-16" />
                    ) : (
                        <div className="divide-y divide-stone-200/80 dark:divide-stone-800">
                            {state.filteredPosts.map((post) => (
                                <ThreadRow
                                    key={post.id}
                                    post={post}
                                    active={state.activePost?.id === post.id}
                                    onOpen={() => openPost(post.id)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </section>

            {/* 右栏：内联阅读与讨论工作台 */}
            <section className="hidden min-w-0 flex-1 overflow-y-auto p-6 pb-20 md:block">
                {state.activePost ? (
                    <PrototypePostDetail post={state.activePost} state={state} compact />
                ) : (
                    <Empty description="选择左侧帖子开始阅读与讨论" className="py-24" />
                )}
            </section>

            {/* 移动端：抽屉打开详情 */}
            <Drawer
                open={mobileDetailOpen}
                onClose={() => setMobileDetailOpen(false)}
                placement="bottom"
                height="86%"
                styles={{ body: { padding: 16 } }}
            >
                {state.activePost && <PrototypePostDetail post={state.activePost} state={state} compact />}
            </Drawer>
        </div>
    );
}

function ThreadRow({ post, active, onOpen }: { post: CommunityPost; active: boolean; onOpen: () => void }) {
    const Icon = KIND_ICONS[post.kind];
    const board = COMMUNITY_BOARDS.find((b) => b.id === post.board);

    return (
        <button
            type="button"
            onClick={onOpen}
            className={`block w-full cursor-pointer px-3 py-2.5 text-left transition ${
                active
                    ? "bg-blue-50/70 dark:bg-blue-950/25"
                    : "hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
            }`}
        >
            <div className="flex items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                    <Icon className="size-3" />
                    {KIND_LABELS[post.kind]}
                </span>
                {board && <span className="truncate text-stone-400">{board.shortLabel}</span>}
                {post.pinned && <span className="text-[10px] text-amber-500">置顶</span>}
                <span className="ml-auto shrink-0 text-[11px] text-stone-400">{post.createdAt}</span>
            </div>

            <div className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug text-stone-900 dark:text-stone-100">
                {post.title}
            </div>
            <div className="mt-1 line-clamp-1 text-[11px] text-stone-500 dark:text-stone-400">{post.summary}</div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-stone-500 dark:text-stone-400">
                <span className="truncate">{post.author.name}</span>
                {post.qaStatus && (
                    <Tag color={post.qaStatus === "solved" ? "green" : "orange"} className="m-0 text-[10px] leading-4">
                        {post.qaStatus === "solved" ? "已解决" : "待解答"}
                    </Tag>
                )}
                {post.readingMinutes && (
                    <span className="inline-flex items-center gap-0.5">
                        <Clock className="size-3" />
                        {post.readingMinutes} 分钟
                    </span>
                )}
                {post.workflowAsset && (
                    <span className="inline-flex items-center gap-0.5">
                        <ListFilter className="size-3" />
                        {post.workflowAsset.minVram}
                    </span>
                )}
                <span className="ml-auto inline-flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-0.5">
                        <Heart className="size-3" />
                        {post.likes}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                        <MessageSquare className="size-3" />
                        {post.comments.length}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                        <GitFork className="size-3" />
                        {post.forks}
                    </span>
                </span>
            </div>
        </button>
    );
}
