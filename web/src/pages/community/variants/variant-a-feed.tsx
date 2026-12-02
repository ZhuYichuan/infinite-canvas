import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Empty, Input, Modal, Tag } from "antd";
import {
    BadgeCheck,
    Bookmark,
    BookOpen,
    Clock,
    Cpu,
    Download,
    Flame,
    Heart,
    MessageSquare,
    Pin,
    Repeat2,
    Search,
    Siren,
    Ticket,
    Trophy,
    Wrench,
} from "lucide-react";

import {
    COMMUNITY_BOARDS,
    COMMUNITY_TRACKS,
    HOT_TOPICS,
    SERIES_COLLECTIONS,
    TAG_DIMENSIONS,
    type CommunityPost,
} from "../prototype-data";
import type { CommunityPrototypeState, CommunitySortMode } from "../use-community-prototype";
import { PrototypePostDetail } from "../components/prototype-post-detail";

const KIND_LABELS: Record<CommunityPost["kind"], string> = {
    showcase: "作品",
    workflow: "工作流",
    template: "模板",
    article: "知识长文",
    plugin: "插件资产",
    qa: "问答",
    poll: "投票",
};

const SORT_TABS: Array<{ id: "hot" | "latest" | "forks" | "unsolved"; label: string; icon: typeof Flame }> = [
    { id: "hot", label: "热门", icon: Flame },
    { id: "latest", label: "最新", icon: Clock },
    { id: "forks", label: "复刻榜", icon: Repeat2 },
    { id: "unsolved", label: "求解中", icon: Ticket },
];

function hasActiveFilters(state: CommunityPrototypeState): boolean {
    return (
        state.activeBoard !== "all" ||
        state.selectedTags.length > 0 ||
        state.selectedTopic !== null ||
        state.searchKeyword.trim() !== ""
    );
}

export function VariantAFeed({ state }: { state: CommunityPrototypeState }) {
    const [detailPostId, setDetailPostId] = useState<string | null>(null);
    const [tagsExpanded, setTagsExpanded] = useState(false);

    const detailPost = useMemo(
        () => state.posts.find((p) => p.id === detailPostId) ?? null,
        [state.posts, detailPostId],
    );

    const boardLabelById = useMemo(
        () => new Map(COMMUNITY_BOARDS.map((board) => [board.id, board.shortLabel])),
        [],
    );

    const topWorkflows = useMemo(
        () =>
            state.posts
                .filter((post) => post.workflowAsset)
                .sort(
                    (a, b) =>
                        (b.workflowAsset?.verifiedRuns ?? 0) + b.forks -
                        ((a.workflowAsset?.verifiedRuns ?? 0) + a.forks),
                )
                .slice(0, 5),
        [state.posts],
    );

    return (
        <div className="h-full overflow-y-auto pb-20">
            <div className="mx-auto flex max-w-[1400px] items-start gap-5 px-4 py-4">
                {/* ===== 左侧导航 ===== */}
                <aside className="sticky top-4 hidden w-56 shrink-0 flex-col gap-4 lg:flex">
                    <div className="rounded-xl border border-black/5 bg-white p-3 dark:border-white/10 dark:bg-[#1c1917]">
                        <div className="mb-2 px-1 text-xs font-medium text-stone-500 dark:text-stone-400">频道</div>
                        <div className="flex flex-col gap-0.5">
                            {COMMUNITY_TRACKS.map((track) => (
                                <button
                                    key={track.id}
                                    type="button"
                                    onClick={() => state.setActiveTrack(track.id)}
                                    className={`rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                                        state.activeTrack === track.id
                                            ? "bg-black/[.06] font-medium text-stone-900 dark:bg-white/10 dark:text-stone-100"
                                            : "text-stone-600 hover:bg-black/[.04] dark:text-stone-400 dark:hover:bg-white/[.06]"
                                    }`}
                                >
                                    {track.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-xl border border-black/5 bg-white p-3 dark:border-white/10 dark:bg-[#1c1917]">
                        <div className="mb-2 px-1 text-xs font-medium text-stone-500 dark:text-stone-400">板块</div>
                        <div className="flex flex-col gap-0.5">
                            <button
                                type="button"
                                onClick={() => state.setActiveBoard("all")}
                                className={`rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                                    state.activeBoard === "all"
                                        ? "bg-black/[.06] font-medium text-stone-900 dark:bg-white/10 dark:text-stone-100"
                                        : "text-stone-600 hover:bg-black/[.04] dark:text-stone-400 dark:hover:bg-white/[.06]"
                                }`}
                            >
                                全部板块
                            </button>
                            {state.visibleBoards.map((board) => (
                                <button
                                    key={board.id}
                                    type="button"
                                    onClick={() => state.setActiveBoard(board.id)}
                                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                                        state.activeBoard === board.id
                                            ? "bg-black/[.06] font-medium text-stone-900 dark:bg-white/10 dark:text-stone-100"
                                            : "text-stone-600 hover:bg-black/[.04] dark:text-stone-400 dark:hover:bg-white/[.06]"
                                    }`}
                                >
                                    <span className="truncate">{board.shortLabel}</span>
                                    {board.badge && (
                                        <span className="shrink-0 rounded bg-emerald-500/10 px-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                                            {board.badge}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-xl border border-black/5 bg-white p-3 dark:border-white/10 dark:bg-[#1c1917]">
                        <div className="mb-2 flex items-center justify-between px-1">
                            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">标签维度</span>
                            <button
                                type="button"
                                onClick={() => setTagsExpanded((prev) => !prev)}
                                className="text-xs text-stone-400 hover:text-stone-600 dark:hover:text-stone-300"
                            >
                                {tagsExpanded ? "收起" : "展开"}
                            </button>
                        </div>
                        <div className="space-y-2.5">
                            {TAG_DIMENSIONS.map((dim) => {
                                const visibleTags = tagsExpanded ? dim.tags : dim.tags.slice(0, 3);
                                return (
                                    <div key={dim.key}>
                                        <div className="mb-1 text-[11px] text-stone-400 dark:text-stone-500">{dim.label}</div>
                                        <div className="flex flex-wrap gap-1">
                                            {visibleTags.map((tag) => {
                                                const active = state.selectedTags.includes(tag);
                                                return (
                                                    <button
                                                        key={tag}
                                                        type="button"
                                                        onClick={() => state.toggleTag(tag)}
                                                        className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                                                            active
                                                                ? "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                                                                : "border-black/10 text-stone-500 hover:bg-black/[.04] dark:border-white/10 dark:text-stone-400 dark:hover:bg-white/[.06]"
                                                        }`}
                                                    >
                                                        {tag}
                                                    </button>
                                                );
                                            })}
                                            {!tagsExpanded && dim.tags.length > 3 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setTagsExpanded(true)}
                                                    className="rounded-full px-1.5 py-0.5 text-[11px] text-stone-400 hover:text-stone-600 dark:hover:text-stone-300"
                                                >
                                                    +{dim.tags.length - 3}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {hasActiveFilters(state) && (
                            <Button size="small" type="text" block className="mt-3" onClick={state.clearAllFilters}>
                                清空筛选
                            </Button>
                        )}
                    </div>

                    <Link to="/community/studio" className="block">
                        <Button type="primary" block icon={<Wrench size={15} />}>
                            工作流适配工坊
                        </Button>
                    </Link>
                </aside>

                {/* ===== 中间信息流 ===== */}
                <main className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/5 bg-white p-2.5 dark:border-white/10 dark:bg-[#1c1917]">
                        <Input
                            className="min-w-[220px] flex-1"
                            variant="borderless"
                            placeholder="分享作品、画布模板、LLM 知识长文或提问..."
                            onFocus={() => state.setComposerOpen(true)}
                            readOnly
                        />
                        <Button type="primary" onClick={() => state.setComposerOpen(true)}>
                            发布内容
                        </Button>
                        <Input
                            className="w-48"
                            allowClear
                            prefix={<Search size={14} className="text-stone-400" />}
                            placeholder="搜索社区内容"
                            value={state.searchKeyword}
                            onChange={(e) => state.setSearchKeyword(e.target.value)}
                        />
                        <div className="flex items-center gap-1">
                            {SORT_TABS.map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => state.setSortMode(tab.id as CommunitySortMode)}
                                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm transition ${
                                        state.sortMode === tab.id
                                            ? "bg-black/[.06] font-medium text-stone-900 dark:bg-white/10 dark:text-stone-100"
                                            : "text-stone-500 hover:bg-black/[.04] dark:text-stone-400 dark:hover:bg-white/[.06]"
                                    }`}
                                >
                                    <tab.icon size={14} />
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {(state.activeBoard !== "all" || state.selectedTags.length > 0 || state.selectedTopic) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-stone-400">当前筛选：</span>
                            {state.activeBoard !== "all" && (
                                <Tag closable onClose={() => state.setActiveBoard("all")} color="blue">
                                    板块：{state.visibleBoards.find((b) => b.id === state.activeBoard)?.shortLabel ?? state.activeBoard}
                                </Tag>
                            )}
                            {state.selectedTopic && (
                                <Tag closable onClose={() => state.toggleTopic(state.selectedTopic ?? "")} color="purple">
                                    #{state.selectedTopic}
                                </Tag>
                            )}
                            {state.selectedTags.map((tag) => (
                                <Tag key={tag} closable onClose={() => state.toggleTag(tag)} color="cyan">
                                    {tag}
                                </Tag>
                            ))}
                        </div>
                    )}

                    {state.filteredPosts.length === 0 ? (
                        <div className="rounded-xl border border-black/5 bg-white py-16 dark:border-white/10 dark:bg-[#1c1917]">
                            <Empty description="没有匹配的内容，试试调整筛选或关键词">
                                <Button onClick={state.clearAllFilters}>重置全部筛选</Button>
                            </Empty>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {state.filteredPosts.map((post) => {
                                const liked = state.likedIds.has(post.id);
                                const bookmarked = state.bookmarkedIds.has(post.id);
                                const installed = state.installedIds.has(post.id);
                                return (
                                    <article
                                        key={post.id}
                                        className="rounded-xl border border-black/5 bg-white p-4 transition hover:border-black/10 dark:border-white/10 dark:bg-[#1c1917] dark:hover:border-white/20"
                                    >
                                        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
                                            {post.pinned && (
                                                <span className="flex items-center gap-0.5 text-rose-500">
                                                    <Pin size={12} /> 置顶
                                                </span>
                                            )}
                                            <Tag color="blue">{boardLabelById.get(post.board) ?? post.board}</Tag>
                                            <Tag>{KIND_LABELS[post.kind]}</Tag>
                                            {post.series && (
                                                <Tag color="purple">
                                                    {post.series.title.slice(0, 10)}… · {post.series.part}
                                                </Tag>
                                            )}
                                            {post.qaStatus && (
                                                <Tag color={post.qaStatus === "solved" ? "green" : "orange"}>
                                                    {post.qaStatus === "solved" ? "已解决" : "待解决"}
                                                </Tag>
                                            )}
                                            {post.readingMinutes && (
                                                <span className="text-stone-400">约 {post.readingMinutes} 分钟</span>
                                            )}
                                            <span className="ml-auto text-stone-400">{post.createdAt}</span>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setDetailPostId(post.id)}
                                            className="block w-full text-left text-[15px] font-semibold text-stone-900 hover:text-sky-600 dark:text-stone-100 dark:hover:text-sky-400"
                                        >
                                            {post.title}
                                        </button>
                                        <p className="mt-1 line-clamp-2 text-sm text-stone-500 dark:text-stone-400">
                                            {post.summary}
                                        </p>

                                        {post.coverImageUrl && (
                                            <img
                                                src={post.coverImageUrl}
                                                alt={post.title}
                                                className="mt-3 h-40 w-full rounded-lg object-cover"
                                            />
                                        )}
                                        {!post.coverImageUrl && post.coverGradient && (
                                            <div className={`mt-3 h-24 w-full rounded-lg bg-gradient-to-r ${post.coverGradient}`} />
                                        )}
                                        {post.templateNodes && (
                                            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                                {post.templateNodes.map((node, i) => (
                                                    <span
                                                        key={`${post.id}-node-${i}`}
                                                        className="flex items-center gap-1 rounded-md border border-black/10 bg-black/[.03] px-2 py-1 text-[11px] text-stone-600 dark:border-white/10 dark:bg-white/[.05] dark:text-stone-300"
                                                    >
                                                        {node.label}
                                                        {i < post.templateNodes!.length - 1 && <span className="text-stone-300">→</span>}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        {post.workflowAsset && (
                                            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-black/[.03] px-3 py-2 text-xs text-stone-500 dark:bg-white/[.05] dark:text-stone-400">
                                                <span className="flex items-center gap-1">
                                                    <Cpu size={13} /> 最低 {post.workflowAsset.minVram}
                                                </span>
                                                {post.workflowAsset.quant && <span>{post.workflowAsset.quant}</span>}
                                                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                                    <BadgeCheck size={13} /> {post.workflowAsset.verifiedRuns} 次跑通
                                                </span>
                                                <span>{post.workflowAsset.slots.length} 个标准槽位</span>
                                            </div>
                                        )}

                                        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                                            {Object.values(post.tags)
                                                .flat()
                                                .filter(Boolean)
                                                .slice(0, 6)
                                                .map((tag) => (
                                                    <span key={tag} className="rounded bg-black/[.04] px-1.5 py-0.5 text-stone-500 dark:bg-white/[.07] dark:text-stone-400">
                                                        {tag}
                                                    </span>
                                                ))}
                                            {post.topics.map((topic) => (
                                                <button
                                                    key={topic}
                                                    type="button"
                                                    onClick={() => state.toggleTopic(topic)}
                                                    className={`rounded px-1.5 py-0.5 ${
                                                        state.selectedTopic === topic
                                                            ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                                                            : "text-purple-500/80 hover:bg-purple-500/5 dark:text-purple-400/80"
                                                    }`}
                                                >
                                                    #{topic}
                                                </button>
                                            ))}
                                        </div>

                                        <div className="mt-3 flex items-center gap-3 border-t border-black/5 pt-2.5 text-xs text-stone-500 dark:border-white/10 dark:text-stone-400">
                                            <span className="flex items-center gap-1.5">
                                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-stone-200 text-[10px] text-stone-600 dark:bg-stone-700 dark:text-stone-300">
                                                    {post.author.avatarText}
                                                </span>
                                                {post.author.name}
                                                {post.author.badge && (
                                                    <span className="text-[10px] text-sky-500">{post.author.badge}</span>
                                                )}
                                            </span>
                                            <div className="ml-auto flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => state.toggleLike(post.id)}
                                                    className={`flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-black/[.05] dark:hover:bg-white/10 ${
                                                        liked ? "text-rose-500" : ""
                                                    }`}
                                                >
                                                    <Heart size={14} fill={liked ? "currentColor" : "none"} />
                                                    {post.likes}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => state.toggleBookmark(post.id)}
                                                    className={`flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-black/[.05] dark:hover:bg-white/10 ${
                                                        bookmarked ? "text-amber-500" : ""
                                                    }`}
                                                >
                                                    <Bookmark size={14} fill={bookmarked ? "currentColor" : "none"} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDetailPostId(post.id)}
                                                    className="flex items-center gap-1 rounded-lg px-2 py-1 transition hover:bg-black/[.05] dark:hover:bg-white/10"
                                                >
                                                    <MessageSquare size={14} />
                                                    {post.comments.length}
                                                </button>
                                                {post.workflowAsset && (
                                                    <>
                                                        <Button
                                                            size="small"
                                                            type="text"
                                                            icon={<Download size={13} />}
                                                            onClick={() => state.installToCanvas(post)}
                                                        >
                                                            {installed ? "已安装" : "一键安装"}
                                                        </Button>
                                                        <Button
                                                            size="small"
                                                            type="text"
                                                            icon={<Wrench size={13} />}
                                                            onClick={() => state.inspectInStudio(post)}
                                                        >
                                                            进工坊
                                                        </Button>
                                                    </>
                                                )}
                                                <Button size="small" type="text" onClick={() => setDetailPostId(post.id)}>
                                                    阅读详情
                                                </Button>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </main>

                {/* ===== 右侧活动 / 话题榜 ===== */}
                <aside className="sticky top-4 hidden w-72 shrink-0 flex-col gap-4 xl:flex">
                    <div className="rounded-xl border border-black/5 bg-gradient-to-br from-rose-500/10 via-amber-500/10 to-orange-500/10 p-4 dark:border-white/10">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-stone-800 dark:text-stone-100">
                            <Trophy size={15} className="text-amber-500" />
                            每周短片挑战
                        </div>
                        <p className="mt-1.5 text-xs leading-5 text-stone-500 dark:text-stone-400">
                            本期主题 #每周短片挑战：用不超过 5 个画布节点讲完一个 6 秒反转故事，优秀作品将置顶展示。
                        </p>
                        <Button
                            size="small"
                            className="mt-2.5"
                            icon={<Siren size={13} />}
                            onClick={() => state.toggleTopic("每周短片挑战")}
                        >
                            {state.selectedTopic === "每周短片挑战" ? "取消查看参赛作品" : "查看参赛作品"}
                        </Button>
                    </div>

                    <div className="rounded-xl border border-black/5 bg-white p-4 dark:border-white/10 dark:bg-[#1c1917]">
                        <div className="mb-2.5 text-sm font-semibold text-stone-800 dark:text-stone-100">热门话题</div>
                        <div className="flex flex-wrap gap-1.5">
                            {HOT_TOPICS.map((topic) => (
                                <button
                                    key={topic}
                                    type="button"
                                    onClick={() => state.toggleTopic(topic)}
                                    className={`rounded-full border px-2.5 py-1 text-xs transition ${
                                        state.selectedTopic === topic
                                            ? "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400"
                                            : "border-black/10 text-stone-500 hover:bg-black/[.04] dark:border-white/10 dark:text-stone-400 dark:hover:bg-white/[.06]"
                                    }`}
                                >
                                    #{topic}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-xl border border-black/5 bg-white p-4 dark:border-white/10 dark:bg-[#1c1917]">
                        <div className="mb-2 text-sm font-semibold text-stone-800 dark:text-stone-100">热门专栏合集</div>
                        <div className="space-y-1">
                            {SERIES_COLLECTIONS.map((series) => (
                                <button
                                    key={series.id}
                                    type="button"
                                    onClick={() => {
                                        state.setActiveTrack("all");
                                        state.setActiveBoard("all");
                                        state.setSearchKeyword(series.title);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-stone-600 transition hover:bg-black/[.04] dark:text-stone-300 dark:hover:bg-white/[.06]"
                                >
                                    <BookOpen size={14} className="shrink-0 text-sky-500" />
                                    <span className="line-clamp-1 flex-1">{series.title}</span>
                                    <span className="shrink-0 text-stone-400">{series.count} 篇</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-xl border border-black/5 bg-white p-4 dark:border-white/10 dark:bg-[#1c1917]">
                        <div className="mb-2 text-sm font-semibold text-stone-800 dark:text-stone-100">
                            认证跑通热门工作流
                        </div>
                        <div className="space-y-1">
                            {topWorkflows.map((post) => (
                                <button
                                    key={post.id}
                                    type="button"
                                    onClick={() => setDetailPostId(post.id)}
                                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-black/[.04] dark:hover:bg-white/[.06]"
                                >
                                    <BadgeCheck size={14} className="shrink-0 text-emerald-500" />
                                    <span className="line-clamp-1 flex-1 text-stone-600 dark:text-stone-300">{post.title}</span>
                                    <span className="shrink-0 text-stone-400">{post.workflowAsset?.verifiedRuns ?? 0} 跑通</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </aside>
            </div>

            <Modal
                open={detailPost !== null}
                onCancel={() => setDetailPostId(null)}
                footer={null}
                width={880}
                title={detailPost?.title}
                destroyOnHidden
            >
                {detailPost && <PrototypePostDetail post={detailPost} state={state} />}
            </Modal>
        </div>
    );
}
