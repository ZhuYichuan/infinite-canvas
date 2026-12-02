import { useState } from "react";
import { Button, Input, Segmented, Select } from "antd";
import {
    BookOpen,
    LayoutGrid,
    List,
    Plus,
    RotateCcw,
    Search,
    SlidersHorizontal,
    User,
} from "lucide-react";

import {
    COMMUNITY_CHANNELS,
    HOT_TOPICS,
    SERIES_COLLECTIONS,
    TAG_DIMENSIONS,
} from "./community-repository";
import type { CommunitySortMode } from "./community-types";
import { CommunityComposerModal } from "./components/community-composer-modal";
import { CommunityCreatorDrawer } from "./components/community-creator-drawer";
import { CommunityGalleryGrid } from "./components/community-gallery-grid";
import { CommunityListView } from "./components/community-list-view";
import { CommunityPostDrawer } from "./components/community-post-drawer";
import { useCommunityState, type CommunityViewMode } from "./use-community-state";

const SORT_OPTIONS: Array<{ value: CommunitySortMode; label: string }> = [
    { value: "hot", label: "热度优先" },
    { value: "latest", label: "最新发布" },
    { value: "forks", label: "复刻最多" },
    { value: "unsolved", label: "仅看待解答" },
];

function FilterChip({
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

export default function CommunityPage() {
    const state = useCommunityState();
    const [filterOpen, setFilterOpen] = useState(false);

    const selectedTagCount = state.selectedTags.length;

    return (
        <div className="h-full overflow-y-auto bg-stone-100 text-stone-800 dark:bg-stone-950 dark:text-stone-100">
            <div className="sticky top-0 z-20 border-b border-stone-200 bg-stone-100/90 backdrop-blur dark:border-stone-800 dark:bg-stone-950/90">
                <div className="mx-auto max-w-[1600px] px-5">
                    <div className="flex flex-wrap items-center gap-2 py-3">
                        <div className="mr-1">
                            <div className="text-base font-bold text-stone-900 dark:text-stone-100">AI 与画布社区</div>
                            <div className="text-[11px] text-stone-500">
                                ComfyUI 画布模板、标准工作流与大语言模型知识共享空间
                            </div>
                        </div>

                        <div className="flex items-center gap-1 rounded-lg bg-stone-200/70 p-1 dark:bg-stone-900">
                            {COMMUNITY_CHANNELS.map((channel) => (
                                <button
                                    key={channel.id}
                                    type="button"
                                    onClick={() => state.setActiveChannel(channel.id)}
                                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs transition ${
                                        state.activeChannel === channel.id
                                            ? "bg-white font-medium text-stone-900 shadow-sm dark:bg-stone-800 dark:text-stone-100"
                                            : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                                    }`}
                                >
                                    {channel.label}
                                </button>
                            ))}
                        </div>

                        <Input
                            allowClear
                            className="!w-56"
                            prefix={<Search className="size-3.5 text-stone-400" />}
                            value={state.searchKeyword}
                            onChange={(e) => state.setSearchKeyword(e.target.value)}
                            placeholder="搜索标题、专栏、槽位、节点…"
                        />

                        <Button
                            type={filterOpen ? "primary" : "default"}
                            icon={<SlidersHorizontal className="size-3.5" />}
                            onClick={() => setFilterOpen((v) => !v)}
                        >
                            多维标签筛选（{selectedTagCount}）
                        </Button>

                        <Button
                            icon={<User className="size-3.5" />}
                            onClick={() => state.setCreatorTarget("me")}
                        >
                            我的社区
                        </Button>

                        <Button
                            type="primary"
                            icon={<Plus className="size-3.5" />}
                            onClick={() => state.setComposerOpen(true)}
                        >
                            发布
                        </Button>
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

                        <div className="ml-auto flex items-center gap-2">
                            <Segmented
                                size="small"
                                value={state.viewMode}
                                onChange={(val) => state.setManualViewMode(val as CommunityViewMode)}
                                options={[
                                    { value: "gallery", icon: <LayoutGrid className="size-3.5" />, label: "画廊" },
                                    { value: "list", icon: <List className="size-3.5" />, label: "列表" },
                                ]}
                            />
                            <Select
                                size="small"
                                value={state.sortMode}
                                className="w-32"
                                options={SORT_OPTIONS}
                                onChange={(value: CommunitySortMode) => state.setSortMode(value)}
                            />
                        </div>
                    </div>

                    {filterOpen && (
                        <div className="space-y-4 border-t border-stone-200 py-4 dark:border-stone-800">
                            <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
                                {TAG_DIMENSIONS.map((dim) => (
                                    <div key={dim.key}>
                                        <div className="mb-1.5 text-[11px] font-semibold text-stone-500">{dim.label}</div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {dim.tags.map((tag) => (
                                                <FilterChip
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
                                        <FilterChip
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
                                    已选 {selectedTagCount} 个标签
                                    {state.selectedTopic ? ` · #${state.selectedTopic}` : ""}，交叉过滤取交集
                                </span>
                                <Button size="small" icon={<RotateCcw className="size-3.5" />} onClick={state.clearAllFilters}>
                                    重置筛选
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="mx-auto max-w-[1600px] px-5 py-5">
                {(state.activeChannel === "all" || state.activeChannel === "llm") && (
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-500">
                            <BookOpen className="size-3.5" />
                            知识专栏合集：
                        </span>
                        {SERIES_COLLECTIONS.map((series) => {
                            const active = state.selectedSeries === series.title;
                            return (
                                <button
                                    key={series.id}
                                    type="button"
                                    onClick={() => state.toggleSeries(series.title)}
                                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                                        active
                                            ? "border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900"
                                            : "border-stone-200 bg-white text-stone-600 hover:border-stone-400 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
                                    }`}
                                >
                                    <span>{series.title}</span>
                                    <span className="opacity-65">{series.count} 篇</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {state.viewMode === "list" ? (
                    <CommunityListView
                        posts={state.filteredPosts}
                        state={state}
                        onOpenPost={(postId) => state.setActivePostId(postId)}
                    />
                ) : (
                    <CommunityGalleryGrid
                        posts={state.filteredPosts}
                        state={state}
                        onOpenPost={(postId) => state.setActivePostId(postId)}
                    />
                )}
            </div>

            <CommunityPostDrawer
                post={state.activePost}
                state={state}
                onClose={() => state.setActivePostId(null)}
            />

            <CommunityComposerModal
                open={state.composerOpen}
                onClose={() => state.setComposerOpen(false)}
                onPublish={state.createPost}
            />

            <CommunityCreatorDrawer
                target={state.creatorTarget}
                state={state}
                onClose={() => state.setCreatorTarget(null)}
                onSelectPost={(postId) => state.setActivePostId(postId)}
            />
        </div>
    );
}
