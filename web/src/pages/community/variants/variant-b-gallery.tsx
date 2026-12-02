import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Drawer, Empty, Input, Select, Tag } from "antd";
import {
    BookOpen,
    Bookmark,
    Check,
    Cpu,
    Download,
    FileQuestion,
    Flame,
    GitFork,
    Heart,
    Images,
    Layers,
    MessageSquare,
    Plus,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Sparkles,
    Timer,
    Wrench,
} from "lucide-react";

import {
    COMMUNITY_BOARDS,
    COMMUNITY_TRACKS,
    HOT_TOPICS,
    TAG_DIMENSIONS,
    type CommunityPost,
    type CommunityPostKind,
} from "../prototype-data";
import type { CommunityPrototypeState, CommunitySortMode } from "../use-community-prototype";
import { PrototypePostDetail } from "../components/prototype-post-detail";

const SORT_OPTIONS: Array<{ value: CommunitySortMode; label: string }> = [
    { value: "hot", label: "热度优先" },
    { value: "latest", label: "最新发布" },
    { value: "forks", label: "复刻最多" },
    { value: "unsolved", label: "仅看待解答" },
];

const KIND_META: Record<CommunityPostKind, { label: string; icon: typeof BookOpen }> = {
    showcase: { label: "作品展示", icon: Images },
    workflow: { label: "工作流", icon: Cpu },
    template: { label: "画布模板", icon: Layers },
    article: { label: "知识专栏", icon: BookOpen },
    plugin: { label: "插件资产", icon: Sparkles },
    qa: { label: "问答", icon: FileQuestion },
    poll: { label: "投票", icon: Flame },
};

const IMAGE_ASPECTS = ["aspect-[16/11]", "aspect-[4/5]", "aspect-[3/2]", "aspect-[5/6]"];

function articleTakeaways(post: CommunityPost): string[] {
    if (!post.markdown) return [];
    return post.markdown
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => /^(#{2,3}\s|\d+\.\s|[-*]\s)/.test(line))
        .map((line) =>
            line
                .replace(/^#{2,3}\s+/, "")
                .replace(/^\d+\.\s+/, "")
                .replace(/^[-*]\s+/, "")
                .replace(/[*`]/g, "")
                .replace(/[:：]\s*$/, ""),
        )
        .filter((line) => line.length > 2)
        .slice(0, 3);
}

function Chip({
    text,
    active,
    onClick,
}: {
    text: string;
    active: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`cursor-pointer rounded-md px-2 py-1 text-[11px] transition ${
                active
                    ? "bg-stone-900 font-medium text-white dark:bg-stone-100 dark:text-stone-900"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
            }`}
        >
            {text}
        </button>
    );
}

function CardFooter({ post, state }: { post: CommunityPost; state: CommunityPrototypeState }) {
    return (
        <div className="mt-3 flex items-center justify-between border-t border-stone-200/70 pt-2.5 text-[11px] text-stone-500 dark:border-stone-800">
            <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                    <Heart className={`size-3.5 ${state.likedIds.has(post.id) ? "text-rose-500" : ""}`} />
                    {post.likes}
                </span>
                <span className="flex items-center gap-1">
                    <MessageSquare className="size-3.5" />
                    {post.comments.length}
                </span>
                {post.forks > 0 && (
                    <span className="flex items-center gap-1">
                        <GitFork className="size-3.5" />
                        {post.forks}
                    </span>
                )}
            </div>
            <span className="truncate">{post.author.name}</span>
        </div>
    );
}

function GalleryCard({
    post,
    index,
    state,
    onOpen,
}: {
    post: CommunityPost;
    index: number;
    state: CommunityPrototypeState;
    onOpen: () => void;
}) {
    const kindMeta = KIND_META[post.kind];
    const KindIcon = kindMeta.icon;
    const boardLabel = COMMUNITY_BOARDS.find((b) => b.id === post.board)?.shortLabel ?? "";
    const isEditorial = post.kind === "article" || (post.kind === "plugin" && !post.coverImageUrl);
    const installed = state.installedIds.has(post.id);
    const topTags = (Object.values(post.tags).flat().filter(Boolean) as string[]).slice(0, 4);

    return (
        <article
            onClick={onOpen}
            className="group mb-4 cursor-pointer break-inside-avoid overflow-hidden rounded-xl border border-stone-200 bg-white transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-lg dark:border-stone-800 dark:bg-stone-900 dark:hover:border-stone-700"
        >
            {/* 视觉大图型卡片：作品 / 模板 / 带封面的工作流 */}
            {post.coverImageUrl && !isEditorial && (
                <div className={`relative overflow-hidden ${IMAGE_ASPECTS[index % IMAGE_ASPECTS.length]}`}>
                    <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                    {post.beforeImageUrl && (
                        <>
                            <img
                                src={post.beforeImageUrl}
                                alt="原图"
                                className="absolute inset-0 h-full w-full object-cover opacity-0 transition duration-300 group-hover:opacity-100"
                            />
                            <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                Before / After · 悬停看原图
                            </span>
                        </>
                    )}
                </div>
            )}

            {/* 编辑型排版封面：LLM / 知识长文 / 插件 */}
            {isEditorial && (
                <div className={`relative bg-gradient-to-br ${post.coverGradient ?? "from-stone-500/15 via-stone-500/8 to-stone-500/12"} p-4`}>
                    <div className="mb-2 flex items-center justify-between">
                        {post.series ? (
                            <span className="rounded bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-stone-700 dark:bg-stone-900/70 dark:text-stone-200">
                                {post.series.title} · {post.series.part}
                            </span>
                        ) : (
                            <span />
                        )}
                        {post.readingMinutes && (
                            <span className="flex items-center gap-1 text-[10px] text-stone-600 dark:text-stone-300">
                                <Timer className="size-3" />
                                {post.readingMinutes} 分钟
                            </span>
                        )}
                    </div>
                    <div className="space-y-1.5 pb-1">
                        {articleTakeaways(post).map((line, i) => (
                            <div
                                key={`${line}-${i}`}
                                className="flex gap-1.5 text-[11px] leading-relaxed text-stone-700 dark:text-stone-200"
                            >
                                <span className="text-stone-400">{i + 1}.</span>
                                <span className="line-clamp-2">{line}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 工作流：拓扑 / 槽位徽章条 */}
            {post.kind === "workflow" && !post.coverImageUrl && (
                <div className="flex flex-wrap gap-1.5 border-b border-stone-200/70 bg-stone-50/70 p-3 dark:border-stone-800 dark:bg-stone-950/40">
                    <span className="rounded bg-stone-900 px-2 py-0.5 text-[10px] font-medium text-white dark:bg-stone-100 dark:text-stone-900">
                        最低显存 {post.workflowAsset?.minVram ?? "-"}
                    </span>
                    {post.workflowAsset?.quant && (
                        <span className="rounded bg-stone-200 px-2 py-0.5 text-[10px] text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                            {post.workflowAsset.quant}
                        </span>
                    )}
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        实测跑通 {post.workflowAsset?.verifiedRuns ?? 0} 次
                    </span>
                </div>
            )}

            {post.templateNodes && post.templateNodes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 border-b border-stone-200/70 bg-stone-50/70 p-3 text-[10px] dark:border-stone-800 dark:bg-stone-950/40">
                    {post.templateNodes.slice(0, 4).map((n, i) => (
                        <span key={`${n.label}-${i}`} className="flex items-center gap-1">
                            <span className="rounded border border-stone-200 bg-white px-1.5 py-0.5 dark:border-stone-700 dark:bg-stone-900">
                                {n.label}
                            </span>
                            {i < Math.min(post.templateNodes!.length, 4) - 1 && <span className="text-stone-400">→</span>}
                        </span>
                    ))}
                    {post.templateNodes.length > 4 && (
                        <span className="text-stone-400">+{post.templateNodes.length - 4}</span>
                    )}
                </div>
            )}

            {/* 问答 / 投票摘要 */}
            {post.kind === "qa" && (
                <div className="flex items-center gap-2 border-b border-stone-200/70 bg-stone-50/70 p-3 text-[11px] dark:border-stone-800 dark:bg-stone-950/40">
                    <Tag color={post.qaStatus === "solved" ? "green" : "orange"} className="m-0 text-[10px]">
                        {post.qaStatus === "solved" ? "已解决" : "待解答"}
                    </Tag>
                    <span className="text-stone-500">{post.comments.length} 条回答</span>
                </div>
            )}

            {post.pollOptions && post.pollOptions.length > 0 && (
                <div className="space-y-1.5 border-b border-stone-200/70 bg-stone-50/70 p-3 dark:border-stone-800 dark:bg-stone-950/40">
                    {post.pollOptions.slice(0, 2).map((opt) => (
                        <div key={opt.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="line-clamp-1 text-stone-600 dark:text-stone-300">{opt.label}</span>
                            <span className="shrink-0 text-stone-400">{opt.votes} 票</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] text-stone-400">
                    <KindIcon className="size-3.5" />
                    <span>{kindMeta.label}</span>
                    <span>·</span>
                    <span>{boardLabel}</span>
                    {post.pinned && <Tag color="red" className="m-0 ml-auto text-[10px]">置顶</Tag>}
                </div>

                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-stone-900 dark:text-stone-100">
                    {post.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
                    {post.summary}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1">
                    {topTags.map((tag) => (
                        <span
                            key={tag}
                            className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500 dark:bg-stone-800 dark:text-stone-400"
                        >
                            {tag}
                        </span>
                    ))}
                    {post.topics.slice(0, 2).map((topic) => (
                        <span key={topic} className="text-[10px] font-medium text-blue-500">
                            #{topic}
                        </span>
                    ))}
                </div>

                {post.workflowAsset && (
                    <div className="mt-3 flex items-center gap-2">
                        <Button
                            size="small"
                            type={installed ? "default" : "primary"}
                            icon={installed ? <Check className="size-3.5" /> : <Download className="size-3.5" />}
                            onClick={(e) => {
                                e.stopPropagation();
                                state.installToCanvas(post);
                            }}
                        >
                            {installed ? "已安装" : "一键安装"}
                        </Button>
                        <Button
                            size="small"
                            icon={<Wrench className="size-3.5" />}
                            onClick={(e) => {
                                e.stopPropagation();
                                state.inspectInStudio(post);
                            }}
                        >
                            适配工坊
                        </Button>
                    </div>
                )}

                <CardFooter post={post} state={state} />
            </div>
        </article>
    );
}

export function VariantBGallery({ state }: { state: CommunityPrototypeState }) {
    const [filterOpen, setFilterOpen] = useState(false);
    const [drawerPostId, setDrawerPostId] = useState<string | null>(null);

    const drawerPost = state.posts.find((p) => p.id === drawerPostId) ?? null;
    const selectedTagCount = state.selectedTags.length;
    const posts = state.filteredPosts;

    return (
        <div className="h-full overflow-y-auto bg-stone-100 pb-20 dark:bg-stone-950">
            {/* 顶部吸顶筛选头 */}
            <div className="sticky top-0 z-20 border-b border-stone-200 bg-stone-100/90 backdrop-blur dark:border-stone-800 dark:bg-stone-950/90">
                <div className="mx-auto max-w-[1600px] px-5">
                    <div className="flex flex-wrap items-center gap-2 py-3">
                        <div className="mr-1">
                            <div className="text-base font-bold text-stone-900 dark:text-stone-100">社区灵感画廊</div>
                            <div className="text-[11px] text-stone-500">按形态、领域、模型栈与硬件多维交叉发现可跑的创意</div>
                        </div>

                        <div className="flex items-center gap-1 rounded-lg bg-stone-200/70 p-1 dark:bg-stone-900">
                            {COMMUNITY_TRACKS.map((track) => (
                                <button
                                    key={track.id}
                                    type="button"
                                    onClick={() => state.setActiveTrack(track.id)}
                                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs transition ${
                                        state.activeTrack === track.id
                                            ? "bg-white font-medium text-stone-900 shadow-sm dark:bg-stone-800 dark:text-stone-100"
                                            : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                                    }`}
                                >
                                    {track.label}
                                </button>
                            ))}
                        </div>

                        <Input
                            allowClear
                            className="!w-56"
                            prefix={<Search className="size-3.5 text-stone-400" />}
                            value={state.searchKeyword}
                            onChange={(e) => state.setSearchKeyword(e.target.value)}
                            placeholder="搜索标题、槽位、插件…"
                        />

                        <Button
                            type={filterOpen ? "primary" : "default"}
                            icon={<SlidersHorizontal className="size-3.5" />}
                            onClick={() => setFilterOpen((v) => !v)}
                        >
                            多维标签筛选（{selectedTagCount}）
                        </Button>

                        <Button type="primary" icon={<Plus className="size-3.5" />} onClick={() => state.setComposerOpen(true)}>
                            发布
                        </Button>

                        <Link
                            to="/community/studio"
                            className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-stone-600 transition hover:bg-black/5 dark:text-stone-300 dark:hover:bg-white/10"
                        >
                            <Wrench className="size-3.5" />
                            工作流适配工坊
                        </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pb-3">
                        <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-1">
                            <button
                                type="button"
                                onClick={() => state.setActiveBoard("all")}
                                className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs transition ${
                                    state.activeBoard === "all"
                                        ? "bg-stone-900 font-medium text-white dark:bg-stone-100 dark:text-stone-900"
                                        : "bg-white text-stone-600 hover:bg-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
                                }`}
                            >
                                全部版块
                            </button>
                            {state.visibleBoards.map((board) => (
                                <button
                                    key={board.id}
                                    type="button"
                                    onClick={() => state.setActiveBoard(board.id)}
                                    title={board.description}
                                    className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-xs transition ${
                                        state.activeBoard === board.id
                                            ? "bg-stone-900 font-medium text-white dark:bg-stone-100 dark:text-stone-900"
                                            : "bg-white text-stone-600 hover:bg-stone-200 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
                                    }`}
                                >
                                    {board.shortLabel}
                                    {board.badge && (
                                        <span className="rounded bg-amber-100 px-1 text-[10px] text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                            {board.badge}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>

                        <div className="ml-auto flex items-center gap-1.5">
                            <span className="text-[11px] text-stone-400">排序</span>
                            <Select
                                size="small"
                                value={state.sortMode}
                                className="w-32"
                                options={SORT_OPTIONS}
                                onChange={(value: CommunitySortMode) => state.setSortMode(value)}
                            />
                        </div>
                    </div>

                    {/* 多维标签矩阵 */}
                    {filterOpen && (
                        <div className="space-y-4 border-t border-stone-200 py-4 dark:border-stone-800">
                            <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
                                {TAG_DIMENSIONS.map((dim) => (
                                    <div key={dim.key}>
                                        <div className="mb-1.5 text-[11px] font-semibold text-stone-500">{dim.label}</div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {dim.tags.map((tag) => (
                                                <Chip
                                                    key={tag}
                                                    text={tag}
                                                    active={state.selectedTags.includes(tag)}
                                                    onClick={() => state.toggleTag(tag)}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div>
                                <div className="mb-1.5 text-[11px] font-semibold text-stone-500">热门话题</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {HOT_TOPICS.map((topic) => (
                                        <Chip
                                            key={topic}
                                            text={`#${topic}`}
                                            active={state.selectedTopic === topic}
                                            onClick={() => state.toggleTopic(topic)}
                                        />
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center justify-between">
                                <span className="text-[11px] text-stone-400">
                                    已选 {selectedTagCount} 个标签{state.selectedTopic ? ` · #${state.selectedTopic}` : ""}，交叉过滤取交集
                                </span>
                                <Button size="small" icon={<RotateCcw className="size-3.5" />} onClick={state.clearAllFilters}>
                                    重置筛选
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* 视觉优先瀑布流画廊 */}
            <div className="mx-auto max-w-[1600px] px-5 py-5">
                {posts.length === 0 ? (
                    <div className="py-24">
                        <Empty description="当前筛选条件下没有内容，试试减少标签" />
                    </div>
                ) : (
                    <div className="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3 xl:columns-4">
                        {posts.map((post, index) => (
                            <GalleryCard
                                key={post.id}
                                post={post}
                                index={index}
                                state={state}
                                onOpen={() => setDrawerPostId(post.id)}
                            />
                        ))}
                    </div>
                )}
            </div>

            <Drawer
                open={!!drawerPost}
                onClose={() => setDrawerPostId(null)}
                width="min(920px, 95vw)"
                title={drawerPost ? "内容详情" : ""}
                destroyOnHidden
            >
                {drawerPost && (
                    <div className="flex items-center gap-3 pb-4">
                        <Bookmark
                            className={`size-4 cursor-pointer ${
                                state.bookmarkedIds.has(drawerPost.id) ? "text-blue-500" : "text-stone-400"
                            }`}
                            onClick={() => state.toggleBookmark(drawerPost.id)}
                        />
                        <span className="text-xs text-stone-400">宽屏阅读抽屉 · 支持长文、工作流规格与评论区</span>
                    </div>
                )}
                {drawerPost && <PrototypePostDetail post={drawerPost} state={state} />}
            </Drawer>
        </div>
    );
}
